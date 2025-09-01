// Controllers/carehomeController.js
const whatsappService = require("../Services/whatsappService");
const ServiceRequest = require('../models/serviceRequestSchema');


// First message when user selects Care Home
exports.handleInitialMessage = async (from, session) => {
    await whatsappService.sendMessage(
        from,
        "You've Selected *Care at Home Services*! \n\nPlease share your *location* 📍 or type your *pincode*"
    );
    session.state = "CARE_HOME_AWAITING_LOCATION"; // 👈 prefixed
};

// Handles follow-up messages in this flow
exports.handleMessage = async (from, messageBody, message, session) => {

    console.log("📩 Incoming message:", messageBody);
    console.log("🔑 Current state:", session.state);

    // ==========================
    // Awaiting Location
    // ==========================
    if (session.state === "CARE_HOME_AWAITING_LOCATION") {
        // ❌ Prevent clicking buttons again
        if (message.type === "interactive") {
            await whatsappService.sendMessage(from, "⚠️ Please give location. Buttons are not valid here.");
            return;
        }

        // Case 1: live location object
        if (messageBody && typeof messageBody === "object" && messageBody.latitude) {
            const { latitude, longitude, address } = messageBody;
            session.data.location = { latitude, longitude, address };
            await whatsappService.sendMessage(from,
                `📍 Thanks! We received your live location: *Lat:* ${latitude}, *Long:* ${longitude}, *Address:* ${address || "N/A"}`
            );
        }

        // Case 2: pincode
        else if (typeof messageBody === "string" && /^\d{6}$/.test(messageBody.trim())) {
            session.data.pincode = messageBody.trim();
            await whatsappService.sendMessage(from, `✅ Thanks! We’ve received your pincode: *${messageBody.trim()}*`);
        }

        // Case 3: free text
        else if (typeof messageBody === "string" && messageBody.trim()) {
            session.data.locationText = messageBody.trim();
            await whatsappService.sendMessage(from, `📍 Got it! Recorded your location/pincode: *${messageBody.trim()}*`);
        }

        // Invalid input
        else {
            await whatsappService.sendInteractiveMessage(from, {
                type: "button",
                body: { text: "⚠️ Could not understand your input. What do you want to do?" },
                action: {
                    buttons: [
                        { type: "reply", reply: { id: "RETRY_LOCATION", title: "Retype Location/Pincode" } },
                        { type: "reply", reply: { id: "RESTART", title: "Restart Flow" } }
                    ]
                }
            });
            return;
        }

        // show service options
        await exports.sendCareHomeOptions(from);
        session.state = "CARE_HOME_CHOOSING_SERVICE";
        return;
    }

    // ==========================
    // Choosing service
    // ==========================
    if (session.state === "CARE_HOME_CHOOSING_SERVICE") {

        if (message.type === "interactive") {
            const choice = message.interactive.button_reply.id;

            if (["CARE_DOCTOR", "CARE_NURSING", "CARE_PHYSIO"].includes(choice)) {
                session.data.service = choice;
                const titles = { CARE_DOCTOR: "Doctor Consultation", CARE_NURSING: "Nursing Care", CARE_PHYSIO: "Physiotherapy" };
                await whatsappService.sendMessage(from, `👨‍⚕️ You selected *${titles[choice]}*`);

                // ✅ Ask for patient name first
                await whatsappService.sendMessage(from, "🧑‍🦱 Please enter the *patient's full name*:");
                session.state = "CARE_HOME_AWAITING_NAME";

            } else {
                await whatsappService.sendMessage(from, "⚠️ Invalid choice. Please select a service again.");
                await exports.sendCareHomeOptions(from);
            }
        } else {
            await whatsappService.sendMessage(from, "⚠️ Please choose a service by clicking a button.");
            await exports.sendCareHomeOptions(from);
        }
        return;
    }

    // ==========================
    // Awaiting Patient Name
    // ==========================
    if (session.state === "CARE_HOME_AWAITING_NAME") {
        if (message.type === "interactive") {
            await whatsappService.sendMessage(from, "⚠️ Please *type the patient's name* (text only).");
            return;
        }

        const name = message.text?.body?.trim();
        if (name && name.length >= 3) {
            session.data.patientName = name;
            await whatsappService.sendMessage(from, `✅ Patient name recorded: *${name}*`);

            // Now ask for age
            await whatsappService.sendMessage(from, "📝 Please enter the *age* of the patient:");
            session.state = "CARE_HOME_AWAITING_AGE";
        } else {
            await whatsappService.sendMessage(from, "⚠️ Invalid name. Please enter a valid *patient name*.");
        }
        return;
    }

    // ==========================
    // Awaiting Age
    // ==========================
    if (session.state === "CARE_HOME_AWAITING_AGE") {
        // ❌ Prevent clicking buttons again
        if (message.type === "interactive") {
            await whatsappService.sendMessage(from, "⚠️ Please *type the age* as a number (e.g., 45). Buttons are not valid here.");
            return;
        }
        const age = message.text?.body?.trim();
        if (age && /^\d{1,3}$/.test(age) && parseInt(age) > 0 && parseInt(age) <= 120) {
            session.data.age = age;
            await whatsappService.sendMessage(from, `✅ Age recorded: *${age} years*`);
            await whatsappService.sendMessage(from, "✍️ Please describe your *health concern* or upload a prescription.");
            session.state = "CARE_HOME_AWAITING_CONCERN";
        } else {
            await whatsappService.sendInteractiveMessage(from, {
                type: "button",
                body: { text: "⚠️ Invalid age. What do you want to do?" },
                action: {
                    buttons: [
                        { type: "reply", reply: { id: "RETRY_AGE", title: "Retype Age" } },
                        { type: "reply", reply: { id: "RESTART", title: "Restart Flow" } }
                    ]
                }
            });
        }
        return;
    }

    // ==========================
    // Awaiting Health Concern / Prescription
    // ==========================
    if (session.state === "CARE_HOME_AWAITING_CONCERN") {
        // ❌ Prevent clicking buttons again
        if (message.type === "interactive") {
            await whatsappService.sendMessage(from, "⚠️ Please give prescription or type health concern. Buttons are not valid here.");
            return;
        }
        if ((message.type === "text" && message.text.body.trim()) || ["image", "document"].includes(message.type)) {
            session.data.concern = message.type === "text" ? message.text.body.trim() : "Prescription Uploaded";
            await whatsappService.sendMessage(from, "✅ Concern/prescription recorded.");
            await whatsappService.sendMessage(from,
                "📑 Doctor suggestion: Dr. Suresh (General Physician)\n⏳ ETA: 45 minutes\nReply *YES* to confirm."
            );
            session.state = "CARE_HOME_CONFIRM_DOCTOR";
        } else {
            await whatsappService.sendInteractiveMessage(from, {
                type: "button",
                body: { text: "⚠️ Could not process your input. What do you want to do?" },
                action: {
                    buttons: [
                        { type: "reply", reply: { id: "RETRY_CONCERN", title: "Retype Concern / Upload Prescription" } },
                        { type: "reply", reply: { id: "RESTART", title: "Restart Flow" } }
                    ]
                }
            });
        }
        return;
    }

    // ==========================
    // Confirm Doctor
    // ==========================
    if (message.type === "text" && message.text.body.trim().toUpperCase() === "YES") {
        const summary = {
            phone: from,
            patientName: session.data.patientName,
            location: session.data.location || session.data.locationText || session.data.pincode || "N/A",
            age: session.data.age || "N/A",
            concern: session.data.concern || "N/A",
            prescription: session.data.prescription ? "Received" : "Not provided",
            service: session.data.service || "CARE_HOME",
            doctor: "Dr. Suresh (General Physician)",
            eta: "45 minutes"
        };

        console.log(summary);

        // ✅ Save to MongoDB
      await exports.saveSummaryToDB(summary)

        // Send confirmation message to user
        await whatsappService.sendMessage(
            from,
            "✅ Booking Confirmed! Details:\n" +
            `🧑‍🦱 Patient: ${summary.patientName}\n` +
            `📍 Location/Pincode: ${summary.location}\n` +
            `🎂 Age: ${summary.age}\n` +
            `🩺 Concern: ${summary.concern}\n` +
            `🧾 Service: ${summary.service}\n` +
            `👨‍⚕️ Doctor: ${summary.doctor}\n` +
            `⏳ ETA: ${summary.eta}\n` +
            `📞 Phone: ${summary.phone}`
        );

        // Back-to-menu button
        await whatsappService.sendInteractiveMessage(from, {
            type: "button",
            body: { text: "🙏 Thank you! What would you like to do next?" },
            action: {
                buttons: [
                    { type: "reply", reply: { id: "RESTART", title: "🔄 Back to Main Menu" } }
                ]
            }
        });

        // Reset session
        session.state = "INITIAL";
        session.data = {};
        session.lastMessage = null;
        return;
    }


    // ==========================
    // Fallback
    // ==========================
    await whatsappService.sendMessage(from, "⚠️ Input not recognized. You can type any message to continue or restart the flow.");
};





exports.sendCareHomeOptions = async (to) => {
    return whatsappService.sendInteractiveMessage(to, {
        type: "button",
        body: {
            text: "🏥 Please choose a Care Home Service:"
        },
        action: {
            buttons: [
                {
                    type: "reply",
                    reply: {
                        id: "CARE_DOCTOR",
                        title: "👨‍⚕️ Consult Doctor"
                    }
                },
                {
                    type: "reply",
                    reply: {
                        id: "CARE_NURSING",
                        title: "👩‍⚕️ Nursing Care"
                    }
                },
                {
                    type: "reply",
                    reply: {
                        id: "CARE_PHYSIO",
                        title: "🧘 Physiotherapy"
                    }
                }
            ]
        }
    });
};

exports.sendTimeSlotOptions = async (to) => {
    return whatsappService.sendInteractiveMessage(to, {
        type: "button",
        body: {
            text: "⏰ Please select a preferred time slot:"
        },
        action: {
            buttons: [
                {
                    type: "reply",
                    reply: { id: "TIME_9AM", title: "🕘 9:00 AM" }
                },
                {
                    type: "reply",
                    reply: { id: "TIME_2PM", title: "🕑 2:00 PM" }
                },
                {
                    type: "reply",
                    reply: { id: "TIME_6PM", title: "🌆 6:00 PM" }
                }
            ]
        }
    });
};


exports.saveSummaryToDB = async (summary) => {
    try {
        const newRequest = new ServiceRequest({
            phone: summary.phone,
            serviceType: summary.service || "CARE_HOME", // default if not provided
            patientName: summary.patientName,
            concern:summary.concern,
            patientAge: summary.age,
            location: typeof summary.location === "object" ? summary.location : { pincode: summary.location },
            prescription: summary.prescription === "Received" ? "Yes" : "No",
            // You can also map other service-specific fields if needed
            // careService, labTests, slot, medicineName, riderAssigned, etc.
            status: "PENDING", // default
        });

        const savedRequest = await newRequest.save();
        console.log("💾 Service request saved:", savedRequest);
        return savedRequest;
    } catch (err) {
        console.error("❌ Error saving service request:", err);
        throw err;
    }
};


