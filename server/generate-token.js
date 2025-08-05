import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret';

const payload = {
  userId: 'test-user-123',
  email: 'test@example.com',
  role: 'user'
};

const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });

console.log('Test JWT Token:');
console.log(token);
console.log('\nCopy this token and run in browser console:');
console.log(`localStorage.setItem('authToken', '${token}')`); 