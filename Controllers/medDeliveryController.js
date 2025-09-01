const whatsappService = require("../Services/whatsappService");

// ==========================
// Initial entry point
// ==========================
exports.handleInitialMessage = async (from, session) => {
    console.log("💊 Medicine Delivery: handleInitialMessage for", from);

    await whatsappService.sendMessage(
        from,
        "💊 You've Selected *Medicine Delivery Service*!\n\n📍 Please share your *Live Location* 📡 or type your *Pincode* to proceed."
    );

    session.state = "MED_DELIVERY_AWAITING_LOCATION";
    session.data = {}; // reset flow data
};

// ==========================
// Handle follow-up messages
// ==========================
exports.handleMessage = async (from, messageBody, message, session) => {
    console.log("💊 Medicine Delivery: incoming →", messageBody);
    console.log("🔑 Current state:", session.state);

    // ==========================
    // Awaiting Location or Pincode
    // ==========================
    if (session.state === "MED_DELIVERY_AWAITING_LOCATION") {
        if (message.type === "location" && messageBody?.latitude && messageBody?.longitude) {
            const { latitude, longitude, address, name } = messageBody;
            session.data.location = { latitude, longitude, address: name || address || "N/A" };
            await whatsappService.sendMessage(
                from,
                `📍 Location received:\n*Lat:* ${latitude}\n*Long:* ${longitude}\n*Address:* ${name || address || "N/A"}`
            );
        } else if (typeof messageBody === "string" && /^[0-9]{6}$/.test(messageBody.trim())) {
            session.data.pincode = messageBody.trim();
            await whatsappService.sendMessage(from, `📍 Pincode *${messageBody.trim()}* recorded!`);
        } else if (message.type === "interactive" && message.interactive?.button_reply?.id === "EXIT") {
            await whatsappService.sendMessage(
                from,
                "🚪 You have exited the medicine order flow. Type *medicine* anytime to start again."
            );
            session.state = "MED_DELIVERY_COMPLETED";
            session.data = {};
            return;
        } else {
            await whatsappService.sendInteractiveMessage(from, {
                type: "button",
                body: { text: "⚠️ Invalid input. Please share your *Live Location* 📡 or type your *6-digit Pincode*." },
                action: {
                    buttons: [
                        { type: "reply", reply: { id: "EXIT", title: "❌ Exit" } }
                    ]
                }
            });
            return;
        }

        // ➡️ Next step → Ask Name
        await whatsappService.sendMessage(from, "👤 Please enter the *Patient Name*:");
        session.state = "MED_DELIVERY_AWAITING_NAME";
        return;
    }

    // ==========================
    // Awaiting Patient Name
    // ==========================
    if (session.state === "MED_DELIVERY_AWAITING_NAME") {
        if (typeof messageBody === "string") {
            const name = messageBody.trim();

            // Regex: Only letters + spaces, min 3 chars
            const validNamePattern = /^[A-Za-z\s]{3,50}$/;

            if (validNamePattern.test(name)) {
                session.data.patientName = name;
                await whatsappService.sendMessage(from, `👤 Name recorded: *${session.data.patientName}*`);

                // ➡️ Next step → Ask Age
                await whatsappService.sendMessage(from, "🎂 Please enter the *Patient Age*:");
                session.state = "MED_DELIVERY_AWAITING_AGE";
            } else {
                await whatsappService.sendInteractiveMessage(from, {
                    type: "button",
                    body: { text: "⚠️ Invalid name. Please enter a valid *patient name* (only letters, min 3 characters)." },
                    action: {
                        buttons: [
                            { type: "reply", reply: { id: "EXIT", title: "❌ Exit" } }
                        ]
                    }
                });
            }
        }
        return;
    }

    // ==========================
    // Awaiting Patient Age
    // ==========================
    if (session.state === "MED_DELIVERY_AWAITING_AGE") {
        if (typeof messageBody === "string" && /^[0-9]{1,3}$/.test(messageBody.trim())) {
            session.data.patientAge = messageBody.trim();
            await whatsappService.sendMessage(from, `🎂 Age recorded: *${session.data.patientAge}* years`);

            // ➡️ Next step → Prescription or Medicine
            await whatsappService.sendMessage(
                from,
                "💊 Please share your *Prescription Photo* 📷 or type the *Medicine Name*:"
            );
            session.state = "MED_DELIVERY_AWAITING_PRESCRIPTION";
        } else {
            await whatsappService.sendMessage(from, "⚠️ Please enter a valid age (numbers only).");
        }
        return;
    }

    // ==========================
    // Awaiting Prescription or Medicine Name
    // ==========================
    if (session.state === "MED_DELIVERY_AWAITING_PRESCRIPTION") {
        if (message.type === "image") {
            session.data.prescription = message.image.id; // store media ID
            await whatsappService.sendMessage(from, "📷 Prescription photo received. ✅");
        } else if (typeof messageBody === "string" && messageBody.trim().length > 2) {
            // user entered medicine name
            session.data.medicineName = messageBody.trim();
            await whatsappService.sendMessage(from, `📝 Medicine *${messageBody.trim()}* noted!`);
        } else if (message.type === "interactive" && message.interactive?.button_reply?.id === "EXIT") {
            // user exits flow
            await whatsappService.sendMessage(
                from,
                "🚪 You have exited the medicine order flow. Type *medicine* anytime to start again."
            );
            session.state = "MED_DELIVERY_COMPLETED";
            session.data = {};
            return;
        } else {
            // invalid input
            await whatsappService.sendInteractiveMessage(from, {
                type: "button",
                body: { text: "⚠️ Invalid input. Please send a *medicine name* (text) or *prescription photo*." },
                action: {
                    buttons: [
                        { type: "reply", reply: { id: "EXIT", title: "❌ Exit" } }
                    ]
                }
            });
            return;
        }

        // ➡️ Proceed to order confirmation
        await whatsappService.sendInteractiveMessage(from, {
            type: "button",
            body: {
                text:
                    `📦 Order received for:\n` +
                    `👤 *Name:* ${session.data.patientName}\n` +
                    `🎂 *Age:* ${session.data.patientAge}\n` +
                    (session.data.medicineName ? `💊 *Medicine:* ${session.data.medicineName}\n` : "📷 *Prescription Attached*\n") +
                    `📍 *Location:* ${session.data.location?.address || "Pincode: " + session.data.pincode}\n\n` +
                    "🚴 Rider: *Suhail (Warmy Partner)*\n" +
                    "💰 Delivery Fee: *₹30*\n" +
                    "💳 Payment: *UPI/Cash on delivery*\n\n" +
                    "👉 Would you like to confirm the order?"
            },
            action: {
                buttons: [
                    { type: "reply", reply: { id: "CONFIRM_ORDER", title: "✅ Yes, Confirm" } },
                    { type: "reply", reply: { id: "CANCEL_ORDER", title: "❌ No, Cancel" } }
                ]
            }
        });

        session.state = "MED_DELIVERY_AWAITING_CONFIRMATION";
        return;
    }

    // ==========================
    // Awaiting Confirmation
    // ==========================
    if (session.state === "MED_DELIVERY_AWAITING_CONFIRMATION") {
        if (message.type === "interactive") {
            const choice = message.interactive.button_reply?.id;

            if (choice === "CONFIRM_ORDER") {
                await whatsappService.sendMessage(
                    from,
                    `✅ Order confirmed!\n\n` +
                    `📦 Patient: *${session.data.patientName}, ${session.data.patientAge} yrs*\n` +
                    (session.data.medicineName ? `💊 Medicine: *${session.data.medicineName}*\n` : "📷 Prescription: Attached\n") +
                    `📍 Delivery: ${session.data.location?.address || "Pincode " + session.data.pincode}\n\n` +
                    "🚴 Rider *Suhail* will start soon.\n🙏 Thank you for choosing Warmy!"
                );
                session.state = "MED_DELIVERY_COMPLETED";
                session.data = {};
                return;
            } else if (choice === "CANCEL_ORDER") {
                await whatsappService.sendMessage(
                    from,
                    "❌ Order cancelled. Type *medicine* if you want to start again."
                );
                session.state = "MED_DELIVERY_COMPLETED";
                session.data = {};
                return;
            } else if (choice === "EXIT") {
                await whatsappService.sendMessage(
                    from,
                    "🚪 You have exited the medicine order flow. Type *medicine* anytime to start again."
                );
                session.state = "MED_DELIVERY_COMPLETED";
                session.data = {};
                return;
            }
        }

        await whatsappService.sendMessage(from, "⚠️ Please confirm using the buttons (Yes/No).");
        return;
    }

    // ==========================
    // Fallback
    // ==========================
    await whatsappService.sendMessage(
        from,
        "⚠️ Input not recognized. Please type *medicine* to restart the flow."
    );
    session.state = "MED_DELIVERY_AWAITING_LOCATION";
    session.data = {};
};
