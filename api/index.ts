import { createApp } from '../backend/dist/app.js';

// Vercel serverless entry point. vercel.json rewrites every /api/* request
// here, and Express keeps its normal routing inside the single function.
export default createApp();
