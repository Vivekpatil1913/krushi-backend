const Order = require('../models/Order');
const Product = require('../models/Product'); // ADD THIS IMPORT
const path = require('path');
const fs = require('fs');

// GET /api/orders - with filtering, pagination, search
exports.getOrders = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      status, 
      search, 
      year,
      sortBy = 'orderDate',
      sortOrder = 'desc'
    } = req.query;

    // Build query object
    const query = {};

    // Status filter
    if (status && ['pending', 'delivered', 'payment_pending'].includes(status)) {
      query.status = status;
    }

    // Year filter
    if (year && year !== 'all') {
      const startDate = new Date(`${year}-01-01T00:00:00.000Z`);
      const endDate = new Date(`${parseInt(year) + 1}-01-01T00:00:00.000Z`);
      query.orderDate = { $gte: startDate, $lt: endDate };
    }

    // Search filter
    if (search) {
      query.$or = [
        { 'customerInfo.firstName': { $regex: search, $options: 'i' } },
        { 'customerInfo.lastName': { $regex: search, $options: 'i' } },
        { 'customerInfo.email': { $regex: search, $options: 'i' } },
        { 'customerInfo.phone': { $regex: search, $options: 'i' } },
        { orderId: { $regex: search, $options: 'i' } },
        { 'items.name': { $regex: search, $options: 'i' } }
      ];
    }

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    // Execute queries
    const [orders, total] = await Promise.all([
      Order.find(query)
        .sort(sortOptions)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Order.countDocuments(query)
    ]);

    // Calculate pagination info
    const totalPages = Math.ceil(total / limitNum);
    const hasNextPage = pageNum < totalPages;
    const hasPrevPage = pageNum > 1;

    res.json({
      success: true,
      orders,
      pagination: {
        currentPage: pageNum,
        totalPages,
        totalOrders: total,
        hasNextPage,
        hasPrevPage,
        ordersPerPage: limitNum
      },
      total // For backward compatibility
    });

  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error while fetching orders', 
      error: error.message 
    });
  }
};

// GET /api/orders/:id - get single order
exports.getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({ 
        success: false, 
        message: 'Order not found' 
      });
    }

    res.json({
      success: true,
      order
    });

  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error while fetching order', 
      error: error.message 
    });
  }
};

// POST /api/orders - create new order with stock management
exports.createOrder = async (req, res) => {
  try {
    let orderData;

    // Check if it's multipart form data with file upload
    if (req.body.orderData) {
      // Parse JSON data from multipart form
      orderData = JSON.parse(req.body.orderData);
      
      // Handle screenshot upload
      if (req.file && orderData.paymentData) {
        orderData.paymentData.transactionScreenshot = `/uploads/${req.file.filename}`;
        orderData.paymentData.hasScreenshot = true;
      }
    } else {
      // Direct JSON payload
      orderData = req.body;
    }

    // Validate required fields
    if (!orderData.orderId || !orderData.customerInfo || !orderData.items || !orderData.pricing) {
      return res.status(400).json({
        success: false,
        message: 'Missing required order data'
      });
    }

    // **STOCK VALIDATION AND MANAGEMENT**
    const stockUpdates = [];
    
    // Validate stock availability for all items
    for (const item of orderData.items) {
      const product = await Product.findById(item._id || item.id);
      
      if (!product) {
        return res.status(400).json({
          success: false,
          message: `Product "${item.name || item.title}" not found`
        });
      }

      // Check if sufficient stock is available
      if (product.stock < item.quantity) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for "${product.name}". Available: ${product.stock}, Requested: ${item.quantity}`
        });
      }

      // Prepare stock update
      stockUpdates.push({
        productId: product._id,
        quantityToReduce: item.quantity
      });
    }

    // **UPDATE PRODUCT STOCK FIRST**
    for (const update of stockUpdates) {
      await Product.findByIdAndUpdate(
        update.productId,
        { $inc: { stock: -update.quantityToReduce } },
        { new: true }
      );
    }

    // Create and save order after successful stock updates
    const order = new Order(orderData);
    await order.save();

    res.status(201).json({
      success: true,
      message: 'Order created successfully and stock updated',
      order
    });

  } catch (error) {
    console.error('Error creating order:', error);
    
    // If order creation fails and we have a file, clean it up
    if (req.file) {
      const filePath = path.join(__dirname, '..', 'uploads', req.file.filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    
    // Handle validation errors
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: validationErrors
      });
    }

    // Handle duplicate order ID
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Order ID already exists'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while creating order',
      error: error.message
    });
  }
};

// PUT /api/orders/:id - update order
exports.updateOrder = async (req, res) => {
  try {
    const order = await Order.findByIdAndUpdate(
      req.params.id, 
      req.body, 
      { new: true, runValidators: true }
    );

    if (!order) {
      return res.status(404).json({ 
        success: false, 
        message: 'Order not found' 
      });
    }

    res.json({
      success: true,
      message: 'Order updated successfully',
      order
    });

  } catch (error) {
    console.error('Error updating order:', error);
    res.status(400).json({ 
      success: false, 
      message: 'Error updating order', 
      error: error.message 
    });
  }
};

// DELETE /api/orders/:id - delete order and restore stock
exports.deleteOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ 
        success: false, 
        message: 'Order not found' 
      });
    }

    // **RESTORE STOCK WHEN DELETING ORDER**
    for (const item of order.items) {
      await Product.findByIdAndUpdate(
        item._id || item.id,
        { $inc: { stock: item.quantity } },
        { new: true }
      );
    }

    // Delete the order
    await Order.findByIdAndDelete(req.params.id);

    // Delete associated screenshot file if exists
    if (order.paymentData?.transactionScreenshot) {
      const filePath = path.join(__dirname, '..', order.paymentData.transactionScreenshot);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    res.json({
      success: true,
      message: 'Order deleted successfully and stock restored'
    });

  } catch (error) {
    console.error('Error deleting order:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error while deleting order', 
      error: error.message 
    });
  }
};

// PATCH /api/orders/toggle-status/:id - toggle order status
exports.toggleStatus = async (req, res) => {
  try {
    const { adminName } = req.body;
    
    if (!adminName || !adminName.trim()) {
      return res.status(400).json({ 
        success: false, 
        message: 'Admin name is required for status confirmation' 
      });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ 
        success: false, 
        message: 'Order not found' 
      });
    }

    const oldStatus = order.status;
    const newStatus = order.status === 'pending' ? 'delivered' : 'pending';
    
    // Update order status and confirmation details
    order.status = newStatus;
    
    if (newStatus === 'delivered') {
      order.confirmedBy = adminName.trim();
      order.confirmedAt = new Date();
    } else {
      // If reverting to pending, clear confirmation details
      order.confirmedBy = null;
      order.confirmedAt = null;
    }

    // Add to status history
    if (!order.statusHistory) {
      order.statusHistory = [];
    }
    
    order.statusHistory.push({
      status: newStatus,
      changedBy: adminName.trim(),
      changedAt: new Date()
    });

    await order.save();

    res.json({
      success: true,
      message: `Order status updated to ${newStatus} by ${adminName}`,
      order
    });

  } catch (error) {
    console.error('Error toggling order status:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error while updating status', 
      error: error.message 
    });
  }
};

// PATCH /api/orders/cancel/:id - cancel order and restore stock
exports.cancelOrder = async (req, res) => {
  try {
    const { adminName, reason } = req.body;
    
    if (!adminName || !adminName.trim()) {
      return res.status(400).json({ 
        success: false, 
        message: 'Admin name is required for order cancellation' 
      });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ 
        success: false, 
        message: 'Order not found' 
      });
    }

    if (order.status === 'cancelled') {
      return res.status(400).json({ 
        success: false, 
        message: 'Order is already cancelled' 
      });
    }

    // **RESTORE STOCK WHEN CANCELLING ORDER**
    for (const item of order.items) {
      await Product.findByIdAndUpdate(
        item._id || item.id,
        { $inc: { stock: item.quantity } },
        { new: true }
      );
    }

    // Update order status
    order.status = 'cancelled';
    order.cancelledBy = adminName.trim();
    order.cancelledAt = new Date();
    order.cancellationReason = reason || 'No reason provided';

    // Add to status history
    if (!order.statusHistory) {
      order.statusHistory = [];
    }
    
    order.statusHistory.push({
      status: 'cancelled',
      changedBy: adminName.trim(),
      changedAt: new Date()
    });

    await order.save();

    res.json({
      success: true,
      message: `Order cancelled successfully by ${adminName}. Stock has been restored.`,
      order
    });

  } catch (error) {
    console.error('Error cancelling order:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error while cancelling order', 
      error: error.message 
    });
  }
};

// GET /api/orders/analytics/stats - get dashboard statistics
exports.getOrderStats = async (req, res) => {
  try {
    const { year } = req.query;
    
    // Build date filter
    let dateFilter = {};
    if (year && year !== 'all') {
      const startDate = new Date(`${year}-01-01T00:00:00.000Z`);
      const endDate = new Date(`${parseInt(year) + 1}-01-01T00:00:00.000Z`);
      dateFilter = { orderDate: { $gte: startDate, $lt: endDate } };
    }

    // Get various statistics
    const [
      totalOrders,
      pendingOrders,
      deliveredOrders,
      totalRevenue,
      recentOrders,
      paymentMethodStats
    ] = await Promise.all([
      Order.countDocuments(dateFilter),
      Order.countDocuments({ ...dateFilter, status: 'pending' }),
      Order.countDocuments({ ...dateFilter, status: 'delivered' }),
      Order.aggregate([
        { $match: dateFilter },
        { $group: { _id: null, total: { $sum: '$pricing.total' } } }
      ]),
      Order.find(dateFilter).sort({ orderDate: -1 }).limit(5).lean(),
      Order.aggregate([
        { $match: dateFilter },
        { $group: { _id: '$paymentMethod', count: { $sum: 1 } } }
      ])
    ]);

    res.json({
      success: true,
      stats: {
        totalOrders,
        pendingOrders,
        deliveredOrders,
        totalRevenue: totalRevenue[0]?.total || 0,
        recentOrders,
        paymentMethodStats
      }
    });

  } catch (error) {
    console.error('Error fetching order statistics:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error while fetching statistics', 
      error: error.message 
    });
  }
};
