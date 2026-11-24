
const express = require('express');
const cors = require('cors');

const app = express();



// Middleware
app.use(cors({
    origin: 'http://localhost:4200'
}));


app.use(express.json());


console.log('Security Platform Backend is running on port 3000');

console.log('Health check endpoint available at http://localhost:3000/health');


// Test route
app.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Security Platform Backend is running!'
    });
});

// Health check
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'OK',
        uptime: process.uptime()
    });
});

module.exports = app;
