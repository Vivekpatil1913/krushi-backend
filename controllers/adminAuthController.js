const Admin = require('../models/Admin');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

exports.register = async (req, res) => {
  try {
    const { username, email, password } = req.body;

    const existingAdmin = await Admin.findOne({ email });
    if (existingAdmin) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    const newAdmin = new Admin({ username, email, password });
    await newAdmin.save();

    const token = jwt.sign({ id: newAdmin._id, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1d' });

    res.json({
      token,
      admin: { username: newAdmin.username, email: newAdmin.email }
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const admin = await Admin.findOne({ email });
    if (!admin) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: admin._id, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1d' });

    res.json({
      token,
      admin: { username: admin.username, email: admin.email }
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error' });
  }
};
