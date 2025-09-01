const axios = require("axios");
const labController = require("../Controllers/labTestController");

const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;
const API_VERSION = process.env.API_VERSION || "v18.0";

const baseURL = `https://graph.facebook.com/${API_VERSION}/${PHONE_NUMBER_ID}/messages`;

/**
 * 📩 Send a simple text message
 */
exports.sendMessage = async (to, message) => {
    try {
        const response = await axios.post(
            baseURL,
            {
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to,
                type: "text",
                text: { body: message },
            },
            {
                headers: {
                    Authorization: `Bearer ${WHATSAPP_TOKEN}`,
                    "Content-Type": "application/json",
                },
            }
        );

        console.log("✅ Message sent successfully to", to);
        return response.data;
    } catch (error) {
        console.error(
            "❌ Error sending message:",
            error.response?.data || error.message
        );
        throw error;
    }
};



/**
 * 📲 Send interactive buttons (for service options)
 */
exports.sendInteractiveMessage = async (to, interactivePayload) => {
    try {
        const response = await axios.post(
            baseURL,
            {
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to,
                type: "interactive",
                interactive: interactivePayload,
            },
            {
                headers: {
                    Authorization: `Bearer ${WHATSAPP_TOKEN}`,
                    "Content-Type": "application/json",
                },
            }
        );

        console.log("✅ Interactive message sent successfully to", to);
        return response.data;
    } catch (error) {
        console.error(
            "❌ Error sending interactive message:",
            error.response?.data || error.message
        );
        throw error;
    }
};

// 📌 Send Back button only
exports.sendBackButton = async (to, bodyText = "⬅️ Go back to the main menu") => {
  try {
    const payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: bodyText },
        action: {
          buttons: [
            {
              type: "reply",
              reply: {
                id: "BACK_BUTTON",
                title: "⬅️ Back"
              }
            }
          ]
        }
      }
    };

    const response = await axios.post(baseURL, payload, {
      headers: {
        Authorization: `Bearer ${WHATSAPP_TOKEN}`,
        "Content-Type": "application/json",
      },
    });

    console.log("✅ Back button sent successfully to", to);
    return response.data;
  } catch (error) {
    console.error("❌ Error sending back button:", error.response?.data || error.message);
    throw error;
  }
};
