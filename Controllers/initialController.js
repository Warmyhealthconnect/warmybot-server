const whatsappService = require("../Services/whatsappService");

const careHomeController = require("./carehomeController");
const labTestController = require("./labTestController");
const medicineDeliveryController = require("./medDeliveryController");

// 🗂️ In-memory session storage
const sessions = new Map();

function getSession(phoneNumber) {
    if (!sessions.has(phoneNumber)) {
        sessions.set(phoneNumber, {
            state: "INITIAL",
            data: {},
            lastMessage: null,
            timestamp: Date.now(),
        });
    }
    return sessions.get(phoneNumber);
}

// ✅ Greeting detector
exports.isGreeting = (text) => {
    const greetings = [
        "hi",
        "hello",
        "hey",
        "hola",
        "good morning",
        "good afternoon",
        "good evening",
    ];
    return greetings.some((g) => text.includes(g));
};

// ✅ Webhook verification (Meta requirement)
exports.verifyWebhook = (req, res) => {
    try {
        const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "warmy_token";
        const mode = req.query["hub.mode"];
        const token = req.query["hub.verify_token"];
        const challenge = req.query["hub.challenge"];

        if (mode && token && mode === "subscribe" && token === VERIFY_TOKEN) {
            console.log("✅ Webhook verified!");
            return res.status(200).send(challenge);
        } else {
            console.log("❌ Webhook verification failed");
            return res.sendStatus(403);
        }
    } catch (err) {
        console.error("❌ Error in verifyWebhook:", err);
        res.sendStatus(500);
    }
};

/**
 * 📌 Step 1: Send welcome options
 */
exports.sendWelcomeOptions = async (from) => {
    const session = getSession(from);
    if (session.lastMessage === "WELCOME_SENT") return; // ✅ skip duplicate
    session.lastMessage = "WELCOME_SENT";

    const welcomeMsg = `Hello and welcome to *Warmy HealthConnect!*\nWe’re here to care for you and your loved ones 💚. \n\nHow can we help you today?\n\nPlease type or choose from below:`;

    await whatsappService.sendInteractiveMessage(from, {
        type: "button",
        body: { text: welcomeMsg },
        action: {
            buttons: [
                { type: "reply", reply: { id: "care_home", title: "🏥 Care at Home" } },
                { type: "reply", reply: { id: "lab_test", title: "🧪 Lab Test" } },
                { type: "reply", reply: { id: "medicine_delivery", title: "💊 Medicine Delivery" } },
            ],
        },
    });

    console.log("✅ Interactive message sent successfully to", from);
};

/**
 * 📌 Step 2: Route service choice
 */
exports.routeServiceChoice = async (from, message, session) => {
    let choice = "";

    if (message.type === "text") {
        choice = message.text.body.toLowerCase();
    } else if (
        message.type === "interactive" &&
        message.interactive.type === "button_reply"
    ) {
        choice = message.interactive.button_reply.id.toLowerCase();
    }

    console.log("📝 User selected:", choice);

    // 🔹 Care Home
    if (choice === "care_home" || choice.includes("care")) {
        session.data.serviceChoice = "CARE_HOME";
        session.state = "CARE_HOME_INITIAL";
        await careHomeController.handleInitialMessage(from, session);
        return;
    }

    // 🔹 Lab Test
    if (choice === "lab_test" || choice.includes("lab")) {
        session.data.serviceChoice = "LAB_TEST";
        session.state = "LAB_TEST_INITIAL";
        await labTestController.handleInitialMessage(from, session);
        return;
    }

    // 🔹 Medicine Delivery
    if (choice === "medicine_delivery" || choice.includes("medicine")) {
        session.data.serviceChoice = "MED_DELIVERY";
        session.state = "MED_DELIVERY_INITIAL";
        await medicineDeliveryController.handleInitialMessage(from, session);
        return;
    }

    // 🔹 Fallback (miscommunication handler)
    await whatsappService.sendMessage(
        from,
        "⚠️ I didn’t understand your choice.\n\n👉 Please type again OR choose *Restart* to go back to the main menu."
    );

};

/**
 * 📌 Step 3: Main receiveMessage (entry point)
 */exports.receiveMessage = async (req, res) => {
    try {
        const entry = req.body.entry?.[0];
        const changes = entry?.changes?.[0];
        const value = changes?.value;
        const message = value?.messages?.[0];

        if (!message) return res.sendStatus(200);

        // ✅ Immediately acknowledge WhatsApp
        res.sendStatus(200);

        const from = message.from;
        const session = getSession(from);

        const messageType = message.type;
        let messageBody = null;

        switch (messageType) {
            case "text":
                messageBody = message.text.body;
                break;
            case "interactive":
                if (message.interactive?.button_reply) {
                    messageBody = message.interactive.button_reply.id;
                } else if (message.interactive?.list_reply) {
                    messageBody = message.interactive.list_reply.id;
                }
                break;
            case "location":
                messageBody = message.location;
                break;
        }

        // ✅ Exit handling (works for text only)
        if (messageType === "text" && messageBody?.toLowerCase() === "exit") {
            sessions.delete(from); // clear current user session
            await whatsappService.sendMessage(
                from,
                "🚪 You have exited the current flow.\nType *hi* to start again."
            );
            return;
        }

        // ✅ Any first message → Welcome
        if (messageType === "text" && messageBody?.toLowerCase() === "hi") {
            session.state = "CHOOSING_SERVICE"; // ✅ ready for button clicks
            session.data = {};
            session.lastMessage = null;
            session.timestamp = Date.now();
            
            await exports.sendWelcomeOptions(from);
            return;
        }

        // ✅ Greeting (if user says hello mid-flow, not hi)
        if (messageType === "text" && exports.isGreeting(message.text.body.toLowerCase())) {
            session.state = "CHOOSING_SERVICE";
            session.data = {};
            session.lastMessage = null;

            await exports.sendWelcomeOptions(from);
            return;
        }

        // ✅ Service choice
        if (session.state === "CHOOSING_SERVICE") {
            await exports.routeServiceChoice(from, message, session);
            return;
        }

        // ✅ Forward to service flows
        if (session.state.startsWith("CARE_HOME")) {
            await careHomeController.handleMessage(from, messageBody, message, session);
        } else if (session.state.startsWith("LAB_TEST")) {
            await labTestController.handleMessage(from, messageBody, message, session);
        } else if (session.state.startsWith("MED_DELIVERY")) {
            await medicineDeliveryController.handleMessage(from, messageBody, message, session);
        } else {
            // Fallback → reset
            session.state = "CHOOSING_SERVICE";
            session.lastMessage = null;
            await exports.sendWelcomeOptions(from);
        }

    } catch (error) {
        console.error("❌ Error in receiveMessage:", error);
        return res.sendStatus(500);
    }
};

