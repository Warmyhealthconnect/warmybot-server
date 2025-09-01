const express = require('express');
const bodyParser = require('body-parser');
require('dotenv').config();

require('./db')

const routes = require('./Routes/routes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Routes
app.use('/', routes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'WhatsApp Bot Server is running' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
//   console.log(`🔗 Webhook URL: https://your-domain.com/webhook`);
  // console.log(`✅ Verify Token: ${process.env.VERIFY_TOKEN || 'warmy_token'}`);
});

module.exports = app;