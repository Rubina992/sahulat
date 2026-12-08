const User = require('../models/User');
const jwt = require('jsonwebtoken');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d'
  });
};

// Register User
const registerUser = async (req, res) => {
  try {
    const { name, email, password, role = 'Customer', phone = '', area = '', inviteCode = '' } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: 'Please fill all fields'
      });
    }

    const userExists = await User.findOne({ email });

    if (userExists) {
      return res.status(400).json({
        message: 'User already exists'
      });
    }

    let finalRole = role === 'Provider' ? 'Provider' : 'Customer';
    if (role === 'Admin') {
      if (!process.env.ADMIN_INVITE_CODE || inviteCode !== process.env.ADMIN_INVITE_CODE) {
        return res.status(403).json({ message: 'Valid admin invite code is required' });
      }
      finalRole = 'Admin';
    }

    const user = await User.create({
      name,
      email,
      password,
      role: finalRole,
      phone,
      area
    });

    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      walletBalance: user.walletBalance,
      token: generateToken(user._id)
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Login User
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if (user && await user.matchPassword(password)) {
      return res.json({
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        walletBalance: user.walletBalance,
        token: generateToken(user._id)
      });
    }

    res.status(401).json({
      message: 'Invalid email or password'
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get Logged-in User
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');

    if (!user) {
      return res.status(404).json({
        message: 'User not found'
      });
    }

    res.json(user);

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  registerUser,
  loginUser,
  getMe
};