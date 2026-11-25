const express = require('express');
const cors = require('cors');

const sequelize = require('./config/db');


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



const PORT = 3000;

async function startServer() {
    try {
        await sequelize.authenticate();

        console.log('Database connected successfully!');

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

    } catch (error) {
        console.error('Database connection failed:', error);
    }
}

startServer();


module.exports = app;
