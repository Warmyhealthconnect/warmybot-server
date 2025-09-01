// Controllers/labTestController.js
const whatsappService = require("../Services/whatsappService");

// ==========================
// Initial entry point
// ==========================
exports.handleInitialMessage = async (from, session) => {
    await whatsappService.sendMessage(
        from,
        "🧪 You've Selected *Lab Test Services*! \n\nPlease share your *location* 📍 or type your *pincode*."
    );
    session.state = "LAB_TEST_AWAITING_LOCATION";
    session.data = {}; // reset flow data
};

// ==========================
// Handle follow-up messages
// ==========================
exports.handleMessage = async (from, messageBody, message, session) => {
    console.log("🧪 LabTest: incoming →", messageBody);
    console.log("🔑 Current state:", session.state);

    // ==========================
    // Awaiting Location or Pincode
    // ==========================
    if (session.state === "LAB_TEST_AWAITING_LOCATION") {
        if (message.type === "interactive") {
            await sendExitButton(from, "⚠️ Please share location or pincode (not buttons).");
            return;
        }

        if (message.type === "location" && messageBody?.latitude && messageBody?.longitude) {
            const { latitude, longitude, address, name } = messageBody;
            session.data.location = { latitude, longitude, address: name || address || "N/A" };
            await whatsappService.sendMessage(
                from,
                `📍 Thanks! Location received:\n*Lat:* ${latitude}\n*Long:* ${longitude}\n*Address:* ${name || address || "N/A"}`
            );
        } else if (typeof messageBody === "string" && /^\d{6}$/.test(messageBody.trim())) {
            session.data.pincode = messageBody.trim();
            await whatsappService.sendMessage(from, `📍 Pincode *${messageBody.trim()}* recorded!`);
        } else {
            await sendExitButton(from, "⚠️ Invalid location/pincode. Please send a valid one.");
            return;
        }

        // Move to next step → Patient Name
        await whatsappService.sendMessage(from, "🧑‍🦱 Please enter the *patient's full name*:");
        session.state = "LAB_TEST_AWAITING_NAME";
        return;
    }

    // ==========================
    // Awaiting Patient Name
    // ==========================
    if (session.state === "LAB_TEST_AWAITING_NAME") {
        if (message.type === "interactive") {
            await sendExitButton(from, "⚠️ Please type the patient's name (text only).");
            return;
        }

        const name = (typeof messageBody === "string" ? messageBody.trim() : null);
        const validNamePattern = /^[A-Za-z\s]{3,50}$/; // Only letters & spaces, 3–50 chars

        if (name && validNamePattern.test(name)) {
            session.data.patientName = name;
            await whatsappService.sendMessage(from, `✅ Patient name recorded: *${name}*`);

            // 👉 Ask for age next
            await whatsappService.sendMessage(from, "🎂 Please enter the *age* of the patient:");
            session.state = "LAB_TEST_AWAITING_AGE";
        } else {
            await sendExitButton(from, "⚠️ Invalid name. Please enter a valid *patient name* (only letters, min 3 characters).");
        }
        return;
    }

    // ==========================
    // Awaiting Age
    // ==========================
    if (session.state === "LAB_TEST_AWAITING_AGE") {
        if (message.type === "interactive") {
            await sendExitButton(from, "⚠️ Please *type the age* as a number.");
            return;
        }

        const age = (typeof messageBody === "string" ? messageBody.trim() : null);
        if (age && /^\d{1,3}$/.test(age) && parseInt(age) > 0 && parseInt(age) <= 120) {
            session.data.age = age;
            await whatsappService.sendMessage(from, `✅ Age recorded: *${age} years*`);

            // 👉 Now proceed to test options
            await exports.sendTestOptions(from);
            session.state = "LAB_TEST_AWAITING_TEST";
        } else {
            await sendExitButton(from, "⚠️ Invalid age. Please type a valid age (1–120).");
        }
        return;
    }

    // ==========================
    // Awaiting Test Selection
    // ==========================
    if (session.state === "LAB_TEST_AWAITING_TEST") {
        if (!session.data.tests) session.data.tests = [];

        if (message.type === "interactive") {
            const choice = message.interactive.list_reply?.id || message.interactive.button_reply?.id;

            if (choice && choice.startsWith("test_")) {
                const testName = choice.replace("test_", "").toUpperCase();
                session.data.tests.push(testName);

                const testPrices = { CBC: "₹500", LFT: "₹800", RFT: "₹700", BLOODSUGAR: "₹300", THYROID: "₹600" };
                const price = testPrices[testName] || "₹--";

                await whatsappService.sendMessage(from, `✅ Test *${testName}* selected!\n💰 Price: *${price}*`);
            } else {
                await sendExitButton(from, "⚠️ Invalid choice. Please select a test again.");
                await exports.sendTestOptions(from);
                return;
            }
        }
        else if (typeof messageBody === "string" && messageBody.trim()) {
            session.data.tests.push(messageBody.trim());
            await whatsappService.sendMessage(
                from,
                `🧾 Custom test *${messageBody.trim()}* noted! (Price will be confirmed by our team)`
            );
        }
        else if (message.type === "image") {
            session.data.prescription = message.image.id;
            await whatsappService.sendMessage(from, "📷 Prescription photo received. ✅");
        }
        else {
            await sendExitButton(from, "⚠️ Please select/type a test name or upload a prescription photo.");
            await exports.sendTestOptions(from);
            return;
        }

        // 👉 Ask if another test is needed
        await whatsappService.sendInteractiveMessage(from, {
            type: "button",
            body: { text: "Would you like to add another test?" },
            action: {
                buttons: [
                    { type: "reply", reply: { id: "ADD_ANOTHER_TEST", title: "➕ Yes, Add Another" } },
                    { type: "reply", reply: { id: "NO_MORE_TESTS", title: "✅ No, Continue" } }
                ]
            }
        });

        session.state = "LAB_TEST_ANOTHER_CONFIRM";
        return;
    }

    // ==========================
    // Confirm Another Test or Move Forward
    // ==========================
    if (session.state === "LAB_TEST_ANOTHER_CONFIRM") {
        if (message.type === "interactive") {
            const choice = message.interactive.button_reply?.id;

            if (choice === "ADD_ANOTHER_TEST") {
                await exports.sendTestOptions(from);
                session.state = "LAB_TEST_AWAITING_TEST";
            }
            else if (choice === "NO_MORE_TESTS") {
                await exports.sendTimeSlotOptions(from);
                session.state = "LAB_TEST_AWAITING_SLOT";
            }
            else {
                await sendExitButton(from, "⚠️ Please choose a valid option.");
            }
        } else {
            await sendExitButton(from, "⚠️ Please confirm if you want to add another test.");
        }
        return;
    }

    // ==========================
    // Awaiting Slot Selection
    // ==========================
    if (session.state === "LAB_TEST_AWAITING_SLOT") {
        if (message.type === "interactive") {
            const choice = message.interactive.button_reply?.id;
            let slotText = null;

            if (choice === "slot_morning") slotText = "Morning (8-10 AM)";
            if (choice === "slot_afternoon") slotText = "Afternoon (1-3 PM)";
            if (choice === "slot_evening") slotText = "Evening (6-8 PM)";

            if (slotText) {
                session.data.slot = slotText;

                // ✅ Build summary object
                const bookingSummary = {
                    phone: from,
                    patientName: session.data.patientName || "N/A",
                    age: session.data.age || "N/A",
                    location: session.data.location || session.data.pincode || "N/A",
                    tests: session.data.tests?.length ? session.data.tests.join(", ") : "N/A",
                    prescription: session.data.prescription ? "📎 Prescription Uploaded" : "❌ Not Provided",
                    slot: slotText,
                    timestamp: new Date().toISOString(), // ⏰ add timestamp for tracking
                };

                // ✅ Send summary to patient
                await whatsappService.sendMessage(
                    from,
                    "✅ *Booking Confirmed!* Here are your details:\n\n" +
                    `🧑‍🦱 Patient: *${bookingSummary.patientName}*\n` +
                    `🎂 Age: *${bookingSummary.age}*\n` +
                    `📍 Location/Pincode: *${JSON.stringify(bookingSummary.location)}*\n` +
                    `🧪 Tests: *${bookingSummary.tests}*\n` +
                    `📷 Prescription: ${bookingSummary.prescription}\n` +
                    `⏰ Slot: *${bookingSummary.slot}*\n` +
                    `📞 Phone: *${bookingSummary.phone}*`
                );

                // 👉 Log summary for backend/DB
                console.log("📌 Lab Test Booking Summary:", bookingSummary);

                await whatsappService.sendInteractiveMessage(from, {
                    type: "button",
                    body: { text: "🙏 Thank you! What would you like to do next?" },
                    action: {
                        buttons: [{ type: "reply", reply: { id: "RESTART", title: "🔄 Back to Main Menu" } }]
                    }
                });

                // reset
                session.state = "INITIAL";
                session.data = {};
                session.lastMessage = null;
                return;
            }
        }

        await sendExitButton(from, "⚠️ Please choose a valid time slot by clicking a button.");
        await exports.sendTimeSlotOptions(from);
        return;
    }


    // ==========================
    // Fallback
    // ==========================
    await sendExitButton(from, "⚠️ Input not recognized. Please type *lab* to restart the flow.");
    session.state = "INITIAL";
    session.data = {};
};

// ==========================
// Helper: Send test options
// ==========================
exports.sendTestOptions = async (to) => {
    return whatsappService.sendInteractiveMessage(to, {
        type: "list",
        header: { type: "text", text: "Available Tests" },
        body: { text: "Please select a test from the list or type your custom test name." },
        footer: { text: "Lab Test Services" },
        action: {
            button: "Choose Test",
            sections: [{
                title: "Popular Lab Tests",
                rows: [
                    { id: "test_cbc", title: "CBC" },
                    { id: "test_lft", title: "LFT" },
                    { id: "test_rft", title: "RFT" },
                    { id: "test_bloodsugar", title: "Blood Sugar" },
                    { id: "test_thyroid", title: "Thyroid" },
                ],
            }],
        },
    });
};

// ==========================
// Helper: Send time slot options
// ==========================
exports.sendTimeSlotOptions = async (to) => {
    return whatsappService.sendInteractiveMessage(to, {
        type: "button",
        body: { text: "⏰ Please choose a preferred time slot for sample collection:" },
        action: {
            buttons: [
                { type: "reply", reply: { id: "slot_morning", title: "Morning (8-10 AM)" } },
                { type: "reply", reply: { id: "slot_afternoon", title: "Afternoon (1-3 PM)" } },
                { type: "reply", reply: { id: "slot_evening", title: "Evening (6-8 PM)" } },
            ],
        },
    });
};

// ==========================
// Helper: Send Exit Button
// ==========================
async function sendExitButton(to, errorText) {
    return whatsappService.sendInteractiveMessage(to, {
        type: "button",
        body: { text: `${errorText}\n\n👉 You can cancel anytime:` },
        action: {
            buttons: [
                { type: "reply", reply: { id: "EXIT", title: "❌ Exit" } }
            ]
        }
    });
}
