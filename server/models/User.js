import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    passwordHash: { type: String }, // user đăng nhập bằng Google thì không có
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
