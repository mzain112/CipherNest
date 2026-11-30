require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { connectDB, closeDB } = require('./models');
const authRoutes = require('./routes/auth.routes');




const app = express();


// Middleware
app.use(cors({ origin: 'http://localhost:4200', credentials: true  }));
app.use(express.json());3/



// Test route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Security Platform Backend is running!',
  });
});


// Health check
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    uptime: process.uptime(),
  });
});


// Routes
app.use('/api/auth', authRoutes);


// Here error handling  will be done ....
app.use((req, res) => {
  res.status(404).json({ status: 'fail', message: 'Route not found.' });
});


// eslint-disable-next-line no-unused-vars

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    status: 'error',
    message: err.message || 'Internal server error.',
  });
});





const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    await connectDB({ sync: process.env.NODE_ENV !== 'production' });

    const server = app.listen(PORT, () => {
      console.log(`Security Platform Backend is running on port ${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/health`);
    });

    const shutdown = () => {
      server.close(async () => {
        await closeDB();
        process.exit(0);
      });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}




startServer();


module.exports = app;