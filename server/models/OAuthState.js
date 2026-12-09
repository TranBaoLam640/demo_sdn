import mongoose from 'mongoose';

const oauthStateSchema = new mongoose.Schema({
    state: { type: String, required: true, unique: true },
    verifier: { type: String, required: true }, // PKCE code_verifier
    createdAt: { type: Date, default: Date.now, expires: 600 }, // tự xoá sau 10 phút
});

export default mongoose.model('OAuthState', oauthStateSchema);
