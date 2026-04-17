import User from '../models/User.js';
import bcrypt from 'bcryptjs';

// Get all users
export const getAllUsers = async (req, res) => {
  try {
    // Filtering by role, course, and search
    const filter = {};
    if (req.query.role) {
      filter.role = req.query.role;
    }
    if (req.query.course && req.query.course.trim() !== '') {
      filter.course = req.query.course.trim();
    }

    // Search by name, email, or course
    let searchQuery = {};
    if (req.query.search && req.query.search.trim() !== '') {
      const search = req.query.search.trim();
      searchQuery = {
        $or: [
          { first_name: { $regex: search, $options: 'i' } },
          { middle_name: { $regex: search, $options: 'i' } },
          { last_name: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
          { course: { $regex: search, $options: 'i' } }
        ]
      };
    }

    // Combine filters
    const finalFilter = Object.keys(searchQuery).length > 0 ? { ...filter, ...searchQuery } : filter;

    // Pagination
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // Count total filtered users
    const total = await User.countDocuments(finalFilter);

    // Fetch filtered and paginated users
    const users = await User.find(finalFilter).skip(skip).limit(limit);

    res.json({
      users,
      total,
      page,
      limit
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get user by ID
export const getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Create user
export const createUser = async (req, res) => {
  try {
    // Default password is '1234' hashed when created from admin
    const hashedPassword = await bcrypt.hash('1234', 10);

    // Require course from request
    const { course, ...rest } = req.body;
    if (!course) {
      return res.status(400).json({ error: 'Course is required' });
    }

    // Generate unique student_id: 03-2425-XXXXXX (x yung unique)
    let student_id;
    let isUnique = false;
    while (!isUnique) {
      const randomDigits = Math.floor(100000 + Math.random() * 900000); // 6 digits
      student_id = `03-2425-${randomDigits}`;
      const existing = await User.findOne({ student_id });
      if (!existing) isUnique = true;
    }

    const userData = {
      ...rest,
      course,
      student_id,
      password: hashedPassword,
    };
    const user = new User(userData);
    await user.save();
    res.status(201).json({ message: 'User created successfully', user });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Update user
export const updateUser = async (req, res) => {
  try {
    const updateData = { ...req.body };
    if (updateData.password) {
      updateData.password = await bcrypt.hash(updateData.password, 10);
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ message: 'User updated successfully', user });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Delete user
export const deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ message: 'User deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
