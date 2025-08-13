import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import bodyParser from "body-parser";
import cors from "cors";
import fetch from "node-fetch";
import { createServer } from 'http';
import { Server } from 'socket.io';
import pkg from "pg";
import { Sequelize, DataTypes, QueryTypes } from "sequelize";
import dotenv from "dotenv";
import { dirname } from "path";
import { fileURLToPath } from "url";
import { createClient } from '@supabase/supabase-js';
import nodemailer from "nodemailer";


// Load environment variables
dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));

// Initialize Express
const app = express();
const server = createServer(app);

const allowedOrigin = process.env.API_BASE;

// For HTTP CORS
app.use(cors({
    origin: allowedOrigin,
    credentials: true
}));

// For Socket.IO
const io = new Server(server, {
    cors: {
        origin: allowedOrigin,
        methods: ["GET", "POST"],
        credentials: true
    }
});

app.use(bodyParser.json());
app.use(express.static(__dirname + "/public"));


// Database setup
const sequelize = new Sequelize(process.env.DATABASE_URL, {
    dialect: 'postgres',
    dialectOptions: {
        ssl: {
            require: true,
            ca: process.env.SUPABASE_CA_CERT
        }
    },
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: {
        max: 10,
        min: 2,
        acquire: 30000,
        idle: 10000
    }
});

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
);


async function connectDB() {
    try {
        await sequelize.authenticate();
        console.log(" Database connected...");

        if (process.env.NODE_ENV === 'development') {
            await sequelize.sync({ alter: true });
            console.log("Database models synchronized");
        }
    } catch (error) {
        console.error(" Database connection error:", error.message);
        process.exit(1);
    }
}
connectDB();

const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465, 
    secure: true, 
    auth: {
        user: process.env.EMAIL_USER, 
        pass: process.env.EMAIL_PASS, 
    },
});



// Define Models
const User = sequelize.define("users", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: { type: DataTypes.STRING, allowNull: false, unique: true },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
    password: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.STRING, allowNull: false, defaultValue: "user" },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: true, freezeTableName: true });

const Amount = sequelize.define("data_amount", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: { type: DataTypes.STRING, allowNull: false },
    total_amt: { type: DataTypes.DECIMAL, defaultValue: 0 },
    total_dep: { type: DataTypes.DECIMAL, defaultValue: 0 },
    total_inv: { type: DataTypes.DECIMAL, defaultValue: 0 },
    active_inv: { type: DataTypes.DECIMAL, defaultValue: 0 },
    total_with: { type: DataTypes.DECIMAL, defaultValue: 0 },
    pend_dep: { type: DataTypes.DECIMAL, defaultValue: 0 },
    pend_with: { type: DataTypes.DECIMAL, defaultValue: 0 }
}, { timestamps: false, freezeTableName: true });

const Profile = sequelize.define("profiles", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: { type: DataTypes.STRING, allowNull: false },
    full_name: { type: DataTypes.STRING, allowNull: false },
    phone: { type: DataTypes.STRING, allowNull: false },
    address: { type: DataTypes.STRING, allowNull: false },
    country: { type: DataTypes.STRING, allowNull: false },
    updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    profile_status: { type: DataTypes.STRING, allowNull: false, defaultValue: "Inactive" }
}, { timestamps: false, freezeTableName: true });

const Transaction = sequelize.define("transactions", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: { type: DataTypes.STRING, allowNull: false },
    type: { type: DataTypes.STRING, allowNull: false },
    method: { type: DataTypes.STRING, allowNull: false },
    amount: { type: DataTypes.DECIMAL, defaultValue: 0 },
    status: { type: DataTypes.STRING, allowNull: true, defaultValue: null },
    inv_status: { type: DataTypes.STRING, allowNull: true, defaultValue: null },
    tx_hash: { type: DataTypes.STRING, allowNull: false },
    createdAt: { type: DataTypes.DATE, defaultValue: Sequelize.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null }
}, {
    timestamps: false,  // Prevent Sequelize from auto-updating `updatedAt`
    freezeTableName: true
});


const Deposit = sequelize.define("deposits", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    method: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.STRING, allowNull: false, defaultValue: "deposit", },
    type: { type: DataTypes.STRING, allowNull: false, defaultValue: "coin", },
    coinGeckoId: { type: DataTypes.STRING, allowNull: false },
    network: { type: DataTypes.STRING, allowNull: false },
    snm: { type: DataTypes.STRING, allowNull: false },
    address: { type: DataTypes.STRING, allowNull: false },
}, { timestamps: false, freezeTableName: true });

const Investment = sequelize.define("invest", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    role: { type: DataTypes.STRING, allowNull: false },
    type: { type: DataTypes.STRING, allowNull: false },
    method: { type: DataTypes.STRING, allowNull: false },
    per_pro: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    duration: { type: DataTypes.INTEGER, allowNull: false },
    min: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    max: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
}, { timestamps: false, freezeTableName: true });

const Chat = sequelize.define("supportChat", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: {
        type: DataTypes.STRING,
        allowNull: false,
        references: { model: "users", key: "username" }
    },
    message: { type: DataTypes.TEXT, allowNull: false },
    sender: { type: DataTypes.ENUM("user", "admin"), allowNull: false },
    status: { type: DataTypes.ENUM("open", "closed"), defaultValue: "open" },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: false, freezeTableName: true });

const Notification = sequelize.define('notifications', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: {
        type: DataTypes.STRING,
        allowNull: false
    },
    role: DataTypes.STRING,
    message: DataTypes.TEXT,
    isRead: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
    }
}, { timestamps: false, freezeTableName: true });


// Define Relationships 
User.hasOne(Amount, { foreignKey: "username", sourceKey: "username" });
User.hasOne(Profile, { foreignKey: "username", sourceKey: "username" });
User.hasMany(Transaction, { foreignKey: "username", sourceKey: "username" });
Amount.belongsTo(User, { foreignKey: "username", targetKey: "username" });
Profile.belongsTo(User, { foreignKey: "username", targetKey: "username" });
Notification.belongsTo(User, { foreignKey: "username", targetKey: "username" });
Transaction.belongsTo(User, { foreignKey: "username", targetKey: "username" });
User.hasMany(Chat, { foreignKey: "username" });
User.hasMany(Chat, { foreignKey: "admin" });
Chat.belongsTo(User, { as: "User", foreignKey: "username" });
Chat.belongsTo(User, { as: "Admin", foreignKey: "admin" });


// Sync the database
sequelize.sync();

// JWT Functions
const refreshTokens = []; // Store valid refresh tokens

// Generate Access Token
function generateAccessToken(user) {
    return jwt.sign({ id: user.id, email: user.email, username: user.username, role: user.role }, process.env.JWT_SECRET, { expiresIn: "1h" });
}

// Generate Refresh Token
function generateRefreshToken(user) {
    const refreshToken = jwt.sign({ id: user.id, email: user.email, username: user.username, role: user.role }, process.env.REFRESH_SECRET, { expiresIn: "7d" });
    refreshTokens.push(refreshToken);
    return refreshToken;
}

// Middleware for authentication
function authMiddleware(req, res, next) {
    const token = req.header("Authorization")?.split(" ")[1];

    if (!token) return res.status(401).json({ message: "Access Denied. No token provided." });

    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
        if (err) {
            // Token is expired or invalid
            return res.status(403).json({ message: "Invalid or expired token." });
        }

        req.user = decoded;
        next();
    });
}

// Middleware for role-based access
const authorizeRole = (roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ message: "Access Denied. Unauthorized role." });
        }
        next();
    };
};

// Login Route
app.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required" });
        }

        // Ensure User model is defined
        const user = await User.findOne({ where: { email } });

        if (!user) {
            return res.status(401).json({ message: "Email doesn't exist" });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid password" });
        }

        const accessToken = generateAccessToken(user);
        const refreshToken = generateRefreshToken(user);

        res.json({
            message: "Login successful",
            accessToken,
            refreshToken,
            username: user.username,
            role: user.role
        });

    } catch (error) {
        console.error("Login error:", error.stack);
        res.status(500).json({ message: "Login error", error: error.message });
    }
});

//validate email
app.post("/validateEmail", async (req, res) => {
    try {
        const { email } = req.body;

        const user = await User.findOne({ where: { email } });

        if (!user) {
            return res.status(401).json({ message: "Email address not found." });
        }

        return res.status(200).json({ message: "Email found" });

    } catch (error) {
        console.error("validate error:", error.stack);
        res.status(500).json({ message: "validate error", error: error.message });
    }

});

// send code
app.post("/verificationCode", async (req, res) => {
    const { email, currentOtpCode } = req.body;
    const code = currentOtpCode;

    const mailOptions = {
        from: process.env.EMAIL_USER,
        to: email,
        subject: "Password Reset Verification Code",
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
            <h2 style="color: #2c3e50; text-align: center;">Password Reset Request</h2>
            <p style="font-size: 16px; color: #333;">
                You have requested to reset your password. Please use the verification code below to proceed:
            </p>
            <div style="text-align: center; margin: 30px 0;">
                <span style="display: inline-block; font-size: 28px; font-weight: bold; color: #ffffff; background-color: #3498db; padding: 15px 30px; border-radius: 6px;">
                    ${code}
                </span>
            </div>
            <p style="font-size: 14px; color: #555;">
                This code is valid for a limited time. If you did not request this password reset, please ignore this email or contact our support team immediately.
            </p>
            <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
            <p style="font-size: 14px; color: #777;">
                Best regards,<br>
                <strong> Investment Support Team</strong>
            </p>
        </div>
    `,
    }


    try {
        await transporter.sendMail(mailOptions);
        res.json({ message: "Verification code sent" });
    } catch (error) {
        console.error("Code sending error:", error);
        res.status(500).json({ message: "Failed to send code to email" });
    }
});

// validate code input
app.post("/validateCode", async (req, res) => {
    const { otpInput, currentOtpCode } = req.body;
    let code = currentOtpCode;

    try {
        if (otpInput === currentOtpCode) {
            res.json({ message: "Verification code validated successfully" });
        } else {
            res.status(400).json({ message: "Incorrect Otp Code input" });
        }
    } catch (error) {
        console.error("Code validation error:", error);
        res.status(500).json({ message: "Server error during code validation" });
    }
});

// update password
app.post("/updatePassword", async (req, res) => {
    const { email, password } = req.body;
    const t = await sequelize.transaction();

    try {
        const user = await User.findOne({ where: { email }, transaction: t });

        if (!user) {
            await t.rollback();
            return res.status(404).json({ message: "Email address not found." });
        }

        const username = user.username;

        // Hash the password
        const hashedPassword = await bcrypt.hash(password, 10);
        user.password = hashedPassword;

        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: email,
            subject: "Your Password Was Successfully Updated",
            html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
            <h2 style="color: #2c3e50; text-align: center;">Password Change Confirmation</h2>
            <p style="font-size: 16px; color: #333;">
                Your password has been successfully updated. If you made this change, no further action is needed.
            </p>
            <p style="font-size: 16px; color: #333;">
                <strong>If you did not authorize this change</strong>, please contact our support team immediately or reply to this email.
            </p>
            <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
            <p style="font-size: 14px; color: #777;">
                Best regards,<br>
                <strong> Investment Support Team</strong>
            </p>
        </div>
    `,
        });


        await Notification.create({ username, role: "user", message: `Password updated successfully!` });

        await user.save({ transaction: t });

        await t.commit();

        res.status(200).json({
            message: "Successfully updated password",
        });
    } catch (error) {
        await t.rollback();
        console.error("Error Updating Old Password:", error);
        res.status(500).json({
            message: "Failed to Update Old Forgetten Password!.", error: error.message
        });
    }
});

// Refresh Token Route
app.post("/refresh", (req, res) => {
    const { refreshToken } = req.body;

    if (!refreshToken || !refreshTokens.includes(refreshToken)) {
        return res.status(403).json({ message: "Invalid refresh token" });
    }

    jwt.verify(refreshToken, process.env.REFRESH_SECRET, (err, user) => {
        if (err) return res.status(403).json({ message: "Invalid refresh token" });

        const newAccessToken = generateAccessToken(user);
        res.json({ accessToken: newAccessToken });
    });
});

// Fetch User Data
app.get("/user_data", authMiddleware, async (req, res) => {
    try {
        const username = req.user.username;
        const user = await User.findOne({ where: { username } });
        const profile = await Profile.findOne({ where: { username } });
        const users = await User.findAll();
        const userProfile = await Profile.findAll();
        const userAmounts = await Amount.findOne();
        const amounts = await Amount.findOne({ where: { username } });
        const transactions = await Transaction.findAll({ where: { username }, order: [["createdAt", "DESC"]] });
        res.json({ user, profile, amounts, userProfile, users, userAmounts, transactions });
    } catch (error) {
        res.status(500).json({ message: "Server error" });
    }
});

//
app.get("/all-users-data", authMiddleware, async (req, res) => {
    try {
        const allUsers = await User.findAll({
            include: [Amount, Profile],
            order: [["createdAt", "DESC"]]
        });

        res.json({ users: allUsers });

    } catch (error) {
        console.error("Error fetching all users:", error);
        res.status(500).json({ message: "Server Error" });
    }
});

// Fetch Crypto Methods
app.get("/get-crypto-methods", authMiddleware, async (req, res) => {
    try {
        const depositMethods = await Deposit.findAll();
        const groupedMethods = depositMethods.reduce((acc, deposit) => {
            const { method, network, address, coinGeckoId } = deposit;
            if (!acc[method]) acc[method] = { name: method, coinGeckoId, networks: [] };
            acc[method].networks.push({ name: network, address });
            return acc;
        }, {});

        res.json(Object.values(groupedMethods));
    } catch (error) {
        console.error("Error fetching deposit methods:", error);
        res.status(500).json({ message: "Server error" });
    }
});


// Fetch investment plans
app.get('/get-invest-offers', authMiddleware, async (req, res) => {
    try {
        const plans = await Investment.findAll({
            where: { role: 'investment', type: 'plan' }
        });
        res.json(plans);
    } catch (error) {
        console.error('Error fetching investment plans:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// fetch deposit method for
app.get('/get-deposit', authMiddleware, async (req, res) => {
    try {
        const depositMEthod = await Deposit.findAll({ order: [["method", "ASC"]] });
        res.json(depositMEthod);
    } catch (error) {
        console.error('Error fetching Deposit Methods:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// add deposit method
app.post("/add-deposit", authMiddleware, async (req, res) => {
    try {
        const { method, network, address, cogoid } = req.body;

        if (!method || !network || !address || !cogoid) {
            return res.status(400).json({
                message: "All Field Are Required!"
            });
        }

        const depMethod = method.toUpperCase();
        const netNetwork = network.charAt(0).toUpperCase() + network.slice(1).toLowerCase();

        const snmm = method + network;

        const depositData = await Deposit.create({
            method: depMethod,
            coinGeckoId: cogoid,
            network: netNetwork,
            snm: snmm,
            address
        });

        res.status(201).json({
            message: "Deposit Added Successfully!", deposit: depositData
        });

    } catch (error) {
        console.error("Error Adding Deposit:", error);
        res.status(500).json({ message: "Failed to Adding Deposit.", error: error.message });
    }

});

// Function to Calculate Remaining Days
const getRemainingDays = (createdAt) => {
    const currentDate = new Date();
    const endDate = new Date(createdAt);
    endDate.setDate(endDate.getDate() + 30);

    const diffTime = endDate - currentDate;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 0;
};

// fetch transactions
app.get("/transaction", authMiddleware, async (req, res) => {
    try {
        const adminTrans = await Transaction.findAll();
        const depositTrans = await Transaction.findAll({
            where: { type: 'Deposit', status: 'pending' },
            order: [["createdAt", "ASC"]]
        });
        const withdrawTrans = await Transaction.findAll({
            where: { type: 'Withdraw', status: 'pending' },
            order: [["createdAt", "ASC"]]
        });
        const investTrans = await Transaction.findAll({
            where: { type: 'Investment', status: 'active' },
            order: [["createdAt", "ASC"]]
        });
        const formattedInvestTrans = investTrans.map((inv) => ({
            ...inv.dataValues,
            remainingDays: getRemainingDays(inv.createdAt),
        }));
        res.json({ adminTrans, depositTrans, withdrawTrans, investTrans: formattedInvestTrans });
    } catch (error) {
        console.error('Error fetching Transactions:', error);
        res.status(500).json({ message: 'Server error' });
    }

});

// add user
app.post("/add-user", authMiddleware, async (req, res) => {
    const { name, username, email, address, country, tel, password, role } = req.body;

    if (!username || !name || !email || !address || !country || !tel || !password) {
        return res.status(400).json({
            message: "All fields are required!"
        });
    }

    const t = await sequelize.transaction(); // start transaction

    try {
        // Hash the password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create user
        const newUser = await User.create({
            username,
            email,
            password: hashedPassword,
            role
        }, { transaction: t });

        // Create profile
        await Profile.create({
            username,
            full_name: name,
            address,
            country,
            phone: tel
        }, { transaction: t });

        // Create amount
        await Amount.create({
            username
        }, { transaction: t });

        // Commit transaction
        await t.commit();

        res.status(201).json({
            message: "Registration successful.",
            registration: newUser
        });

    } catch (error) {
        // Roll back on error
        await t.rollback();
        console.error("Registration error:", error);
        res.status(500).json({
            message: "Registration failed.",
            error: error.message
        });
    }
});

// update user
app.post("/update-user", authMiddleware, async (req, res) => {
    try {
        const { id, username, status } = req.body;

        if (!username || !id) {
            return res.status(400).json({ message: "Username and status are required." });
        }

        const userProfile = await Profile.findOne({ where: { username } });

        if (!userProfile) {
            return res.status(404).json({ message: "User not found." });
        }

        userProfile.profile_status = status;
        await userProfile.save();

        res.status(200).json({
            message: "Successfully updated user status",
            userProfile
        });
    } catch (error) {
        console.error("Error updating user status:", error);
        res.status(500).json({ message: "Failed to update user status.", error: error.message });
    }
});

// delete user
app.post("/delete-user", authMiddleware, async (req, res) => {
    try {
        const { id, username } = req.body;

        if (!id || !username) {
            return res.status(400).json({ message: "Id Row is required!" });
        }

        const userRow = await User.findOne({ where: { id, username } });
        const userProfile = await Profile.findOne({ where: { id, username } });
        const userAmount = await Amount.findOne({ where: { id, username } });

        if (!userRow) {
            return res.status(400).json({
                message: "User record not found in User table!."
            });
        }

        if (!userProfile) {
            return res.status(404).json({ message: "User record not found in Profile table!." });
        }

        if (!userAmount) {
            return res.status(404).json({ message: "User record not found in Amount table!." });
        }

        await userProfile.destroy();
        await userAmount.destroy();
        await userRow.destroy();

        res.status(200).json({
            message: "Successfully deleted user",
            userRow, userProfile, userAmount
        });
    } catch (error) {
        console.error(`Error deleting user details:`, error);
        res.status(500).json({ message: `Failed to user details.`, error: error.message });
    }
});

// Process Deposit
app.post("/process-deposit", authMiddleware, async (req, res) => {
    const t = await sequelize.transaction();

    try {
        const { username, method, amount, tx_hash } = req.body;

        if (!username || !method || !amount || !tx_hash) {
            await t.rollback();
            return res.status(400).json({ message: "All fields are required." });
        }

        const user = await User.findOne({ where: { username }, transaction: t });
        if (!user) {
            await t.rollback();
            return res.status(404).json({ message: "User not found." });
        }

        const userAmount = await Amount.findOne({ where: { username }, transaction: t });
        const adminAmount = await Amount.findOne({ where: { username: "admin" }, transaction: t });

        if (!userAmount) {
            await t.rollback();
            return res.status(404).json({ message: "User balance not found." });
        }

        if (!adminAmount) {
            await t.rollback();
            return res.status(404).json({ message: "Admin balance not found." });
        }

        // Step 1: Update pending deposit balances
        userAmount.pend_dep = parseFloat(userAmount.pend_dep) + parseFloat(amount);
        adminAmount.pend_dep = parseFloat(adminAmount.pend_dep) + parseFloat(amount);
        await userAmount.save({ transaction: t });
        await adminAmount.save({ transaction: t });

        // Step 2: Create transaction
        const depositData = {
            username,
            type: "Deposit",
            method,
            amount,
            status: "pending",
            tx_hash
        };
        const newDeposit = await Transaction.create(depositData, { transaction: t });

        // Create notifications for user and admin (outside transaction)
        const userMessage = `Pending Deposit of $${amount} via ${method} is pending approval.`;
        const adminMessage = `User ${username} initiated a deposit of $${amount} via ${method}.`;

        const getRandomColor = () => {
            const colors = ['bg-danger', 'bg-success', 'bg-primary', 'bg-warning', 'bg-info'];
            return colors[Math.floor(Math.random() * colors.length)];
        };

        const sendNotification = async ({ username, role, message }) => {
            const firstLetter = message.charAt(0).toUpperCase();
            const colorClass = getRandomColor();
            const notification = await Notification.create({ username, role, message });
            io.emit("new-notification", {
                ...notification.dataValues,
                firstLetter,
                colorClass
            });
        };


        await sendNotification({ username, role: "user", message: userMessage });
        await sendNotification({ username, role: "admin", message: adminMessage });

        // If all succeeded
        await t.commit();
        res.status(201).json({ message: "Deposit submitted successfully!", transaction: newDeposit });

    } catch (error) {
        await t.rollback(); // Undo any changes
        console.error("Error processing deposit:", error);
        res.status(500).json({ message: "Failed to process deposit.", error: error.message });
    }
});

// Process Investment
app.post("/invest", authMiddleware, async (req, res) => {
    const t = await sequelize.transaction();

    try {
        const { username, planId, planMethod, percentage, amount, weekly_profit, monthly_profit, total_profit } = req.body;

        const investMethod = planMethod.charAt(0).toUpperCase() + planMethod.slice(1).toLowerCase();


        if (!username || !planId || !planMethod || !amount) {
            await t.rollback();
            return res.status(400).json({ success: false, message: "Missing required fields" });
        }

        const user = await User.findOne({ where: { username }, transaction: t });

        if (!user) {
            await t.rollback();
            return res.status(404).json({ message: "User not found." });
        }

        const investAmount = await Amount.findOne({ where: { username }, transaction: t });
        const adminsAmount = await Amount.findOne({ where: { username: "admin" }, transaction: t });

        if (!investAmount) {
            await t.rollback();
            return res.status(404).json({ message: "User balance not found." });
        }

        if (!adminsAmount) {
            await t.rollback();
            return res.status(404).json({ message: "Admin balance not found." });
        }

        investAmount.total_amt = parseFloat(investAmount.total_amt) - parseFloat(amount);
        investAmount.active_inv = parseFloat(investAmount.active_inv) + parseFloat(amount);
        adminsAmount.active_inv = parseFloat(adminsAmount.active_inv) + parseFloat(amount);

        await investAmount.save({ transaction: t });
        await adminsAmount.save({ transaction: t });

        const investData = {
            username,
            type: "Investment",
            method: `${planMethod.charAt(0).toUpperCase() + planMethod.slice(1)} (${percentage}%)`,
            amount,
            status: "active",
            tx_hash: planMethod === "basic"
                ? `${weekly_profit}/${total_profit}`
                : `${monthly_profit}/${total_profit}`
        };
        const newInvestment = await Transaction.create(investData, { transaction: t });

        const userMessage = `Investment proposal of $${amount} via ${investMethod}(${percentage}%) is under review.`;
        const adminMessage = `User ${username} proposed an investment of $${amount} via ${investMethod}(${percentage}%).`;

        const getRandomColor = () => {
            const colors = ['bg-danger', 'bg-success', 'bg-primary', 'bg-warning', 'bg-info'];
            return colors[Math.floor(Math.random() * colors.length)];
        };

        const sendNotification = async ({ username, role, message }) => {
            const firstLetter = message.charAt(0).toUpperCase();
            const colorClass = getRandomColor();
            const notification = await Notification.create({ username, role, message });
            io.emit("new-notification", {
                ...notification.dataValues,
                firstLetter,
                colorClass
            });
        };

        await sendNotification({ username, role: "user", message: userMessage });
        await sendNotification({ username, role: "admin", message: adminMessage });

        await t.commit();
        res.status(201).json({ message: "Investment proposal submitted successfully!", transaction: newInvestment });

    } catch (error) {
        await t.rollback();
        console.error("Error activating investment:", error);
        res.status(500).json({ message: "Failed to activate investment.", error: error.message });
    }
});

// Send Verification code for confirming withdrawal
app.post("/send-verification-email", async (req, res) => {
    const { username, code } = req.body;

    const user = await User.findOne({ where: { username } });

    if (!user) {
        return res.status(404).json({ message: "User not found." });
    }

    const mailOptions = {
        from: process.env.EMAIL_USER,
        to: user.email,
        subject: "Withdrawal Request Verification Code",
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
            <h2 style="color: #2c3e50; text-align: center;">Withdrawal Verification Code</h2>
            <p style="font-size: 16px; color: #333;">Hello <strong>${user.username}</strong>,</p>
            <p style="font-size: 16px; color: #333;">
                To proceed with your withdrawal request, please use the following verification code:
            </p>
            <div style="text-align: center; margin: 30px 0;">
                <span style="display: inline-block; font-size: 28px; font-weight: bold; color: #ffffff; background-color: #3498db; padding: 15px 30px; border-radius: 6px;">
                    ${code}
                </span>
            </div>
            <p style="font-size: 14px; color: #555;">
                This code is valid for a limited time. If you did not request this action, please contact our support team immediately.
            </p>
            <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
            <p style="font-size: 14px; color: #777;">
                Best regards,<br>
                <strong> Investment Support Team</strong>
            </p>
        </div>
    `,
    };


    try {
        await transporter.sendMail(mailOptions);
        res.json({ message: "Verification code sent" });
    } catch (error) {
        console.error("Email sending error:", error);
        res.status(500).json({ message: "Failed to send code to email" });
    }
});

// Submit Withdrawal
app.post("/withdraw", authMiddleware, async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { username, method, network, amount, address } = req.body;

        const withMethod = method.toUpperCase();
        const networkMethod = network.charAt(0).toUpperCase() + network.slice(1).toLowerCase();

        // Validate input
        if (!username || !method || !network || !amount || !address) {
            await t.rollback();
            return res.status(400).json({ message: "All fields are required." });
        }

        // Check if the username exists in the users table
        const user = await User.findOne({ where: { username }, transaction: t });

        if (!user) {
            await t.rollback();
            return res.status(404).json({ message: "User not found." });
        }

        const withdrawAmount = await Amount.findOne({ where: { username }, transaction: t });
        const adminsAmount = await Amount.findOne({ where: { username: "admin" }, transaction: t });

        if (!withdrawAmount) {
            await t.rollback();
            return res.status(404).json({ message: "User balance not found." });
        }

        if (!adminsAmount) {
            await t.rollback();
            return res.status(404).json({ message: "Admin balance not found." });
        }

        withdrawAmount.total_amt = parseFloat(withdrawAmount.total_amt) - parseFloat(amount);
        withdrawAmount.pend_with = parseFloat(withdrawAmount.pend_with) + parseFloat(amount);
        adminsAmount.pend_with = parseFloat(adminsAmount.pend_with) + parseFloat(amount);

        await withdrawAmount.save({ transaction: t });
        await adminsAmount.save({ transaction: t });

        const withdrawalData = {
            username,
            type: "Withdraw",
            method: `${method.charAt(0).toUpperCase() + method.slice(1)} (${network})`,
            amount,
            status: "pending",
            tx_hash: address
        };

        const newWithdrawal = await Transaction.create(withdrawalData, { transaction: t });

        // Send confirmation email
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: user.email,
            subject: "Withdrawal Request Confirmation",
            html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
            <h2 style="color: #2c3e50; text-align: center;">Withdrawal Request Received</h2>
            <p style="font-size: 16px; color: #333;">Hello <strong>${user.username}</strong>,</p>
            <p style="font-size: 16px; color: #333;">
                We have received your withdrawal request of <strong>$${amount}</strong> via <strong>${withMethod} (${networkMethod})</strong>.
            </p>
            <p style="font-size: 16px; color: #333;">
                <strong>Wallet ID:</strong><br>
                <span style="font-family: monospace; font-size: 15px; background-color: #eef2f7; padding: 6px 10px; border-radius: 4px; display: inline-block;">
                    ${withdrawalData.tx_hash}
                </span>
            </p>
            <p style="font-size: 14px; color: #555;">
                Your request is currently being processed. You will receive a notification once the transaction is completed.
            </p>
            <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
            <p style="font-size: 14px; color: #777;">
                Best regards,<br>
                <strong> Investment Support Team</strong>
            </p>
        </div>
    `,
        };


        await transporter.sendMail(mailOptions);

        const userMessage = `Pending Withdrawal request of $${amount} via ${withMethod}(${networkMethod}) is under review.`;
        const adminMessage = `User ${username} proposed a withdraw request  of $${amount} via ${withMethod}(${networkMethod}).`;

        const sendNotification = async ({ username, role, message }) => {
            const notification = await Notification.create({ username, role, message });
        };

        await sendNotification({ username, role: "user", message: userMessage });
        await sendNotification({ username, role: "admin", message: adminMessage });

        // Run database insertion and email sending simultaneously
        await t.commit();

        // Send success response if both operations succeed
        res.status(201).json({
            message: "Withdrawal submitted successfully! Check your email for confirmation!.",
            transaction: newWithdrawal
        });

    } catch (error) {
        await t.rollback();
        console.error("Error submitting withdrawal:", error);
        res.status(500).json({ message: "Failed to submit withdrawal.", error: error.message });
    }
});

//update deposit method address
app.post("/update-deposit", authMiddleware, async (req, res) => {
    try {
        const { id, address } = req.body;

        if (!address) {
            return res.status(400).json({ message: "Address is required!" });
        }

        const addressRow = await Deposit.findOne({ where: { id } });

        if (!addressRow) {
            return res.status(400).json({
                message: "Row not found!"
            });
        }

        addressRow.address = address;
        await addressRow.save();

        res.status(200).json({
            message: "Successfully updated Address",
            addressRow
        });
    } catch (error) {
        console.error("Error updating Address:", error);
        res.status(500).json({ message: "Failed to update Address.", error: error.message });
    }
});

//update Investment plan
app.post("/update-invest", authMiddleware, async (req, res) => {
    try {
        const { plan, min, max, per, duration } = req.body;

        if (!plan || !per || !min || !duration || !max) {
            return res.status(400).json({ message: "Information is required!" });
        }

        const investRow = await Investment.findOne({ where: { method: plan } });

        if (!investRow) {
            return res.status(400).json({
                message: "Row not found!"
            });
        }

        investRow.per_pro = per;
        investRow.min = min;
        investRow.duration = duration;
        investRow.max = max;
        await investRow.save();

        res.status(200).json({
            message: "Successfully updated Investment plan",
            investRow
        });
    } catch (error) {
        console.error("Error updating Investment plan:", error);
        res.status(500).json({ message: "Failed to update Investment plan.", error: error.message });
    }
});

// delete deposit transaction
app.post("/delete-Trans", authMiddleware, async (req, res) => {
    try {
        const { id, username, amount, type } = req.body;

        if (!id || !username, !amount, !type) {
            return res.status(400).json({ message: "Id Row is required!" });
        }

        const transRow = await Transaction.findOne({ where: { id, type } });
        const userAmount = await Amount.findOne({ where: { username } });
        const adminsAmount = await Amount.findOne({ where: { username: "admin" } });

        if (!transRow) {
            return res.status(400).json({
                message: "Row not found!"
            });
        }

        if (!userAmount) {
            return res.status(404).json({ message: "User not found in Amount table." });
        }

        if (!adminsAmount) {
            return res.status(404).json({ message: "Admin record not found in Amount table." });
        }

        if (type === "Deposit") {
            transRow.updatedAt = new Date();
            transRow.status = "processing";

            userAmount.pend_dep = parseFloat(userAmount.pend_dep) - parseFloat(amount);

            adminsAmount.pend_dep = parseFloat(adminsAmount.pend_dep) - parseFloat(amount);
        } else if (type === "Withdraw") {
            transRow.status = "processing";
            transRow.updatedAt = new Date();

            userAmount.pend_with = parseFloat(userAmount.pend_with) - parseFloat(amount);

            adminsAmount.pend_with = parseFloat(adminsAmount.pend_with) - parseFloat(amount);
        }

        await transRow.save();
        await userAmount.save();
        await adminsAmount.save();

        res.status(200).json({
            message: "Successfully deleted row",
            transRow
        });
    } catch (error) {
        console.error(`Error deleting ${type} transaction:`, error);
        res.status(500).json({ message: `Failed to ${type} transaction.`, error: error.message });
    }
});

// Confirm Transaction
app.post("/confirm-Trans", authMiddleware, async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { id, username, amountAfterSlash, amount, type, method, address } = req.body;

        const user = await User.findOne({ where: { username }, transaction: t });
        if (!user) {
            await t.rollback();
            return res.status(404).json({ message: "User not found." });
        }

        const transRow = await Transaction.findOne({ where: { id, type }, transaction: t });
        const userAmount = await Amount.findOne({ where: { username }, transaction: t });
        const adminsAmount = await Amount.findOne({ where: { username: "admin" }, transaction: t });

        if (!transRow) {
            await t.rollback();
            return res.status(404).json({ message: "Transaction row not found." });
        }

        if (!userAmount || !adminsAmount) {
            await t.rollback();
            return res.status(404).json({ message: "User or Admin record not found in Amount table." });
        }

        const parsedAmount = parseFloat(amount);
        const parsedAmountAfterSlash = parseFloat(amountAfterSlash);

        // Handle each transaction type
        if (type === "Deposit") {
            // Validate required fields
            if (!id || !username || !amount || !method) {
                await t.rollback();
                return res.status(400).json({ message: "All fields are required." });
            }
            transRow.status = "completed";
            transRow.updatedAt = new Date();

            userAmount.total_amt = parseFloat(userAmount.total_amt) + parsedAmount;
            userAmount.total_dep = parseFloat(userAmount.total_dep) + parsedAmount;
            userAmount.pend_dep = parseFloat(userAmount.pend_dep) - parsedAmount;

            adminsAmount.total_amt = parseFloat(adminsAmount.total_amt) + parsedAmount;
            adminsAmount.total_dep = parseFloat(adminsAmount.total_dep) + parsedAmount;
            adminsAmount.pend_dep = parseFloat(adminsAmount.pend_dep) - parsedAmount;

            await transporter.sendMail({
                from: process.env.EMAIL_USER,
                to: user.email,
                subject: "Deposit Has Been Credited",
                html: `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
                        <h2 style="color: #2c3e50; text-align: center;">Deposit Confirmation</h2>
                        <p style="font-size: 16px; color: #333;">Hello <strong>${user.username}</strong>,</p>
                        <p style="font-size: 16px; color: #333;">
                            Your deposit request of <strong>$${parsedAmount}</strong> via <strong>${method.toUpperCase()}</strong> has been successfully added to your account.
                        </p>
                        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
                        <p style="font-size: 14px; color: #777;">
                            Best regards,<br>
                            <strong> Investment Support Team</strong>
                        </p>
                    </div>
                `

            });

            await Notification.create({ username, role: "user", message: `Credited Deposit of $${parsedAmount} via ${method} has been added!` });
            await Notification.create({ username, role: "admin", message: `User ${username}'s deposit of $${parsedAmount} via ${method} has been approved and credited.` });

        } else if (type === "Withdraw") {
            // Validate required fields
            if (!id || !username || !amount || !type || !method || !address) {
                await t.rollback();
                return res.status(400).json({ message: "All fields are required." });
            }
            transRow.status = "completed";
            transRow.updatedAt = new Date();

            // userAmount.total_amt = parseFloat(userAmount.total_amt) + parsedAmount;
            userAmount.total_with = parseFloat(userAmount.total_with) + parsedAmount;
            userAmount.pend_with = parseFloat(userAmount.pend_with) - parsedAmount;

            adminsAmount.total_amt = parseFloat(adminsAmount.total_amt) - parsedAmount;
            adminsAmount.total_with = parseFloat(adminsAmount.total_with) + parsedAmount;
            adminsAmount.pend_with = parseFloat(adminsAmount.pend_with) - parsedAmount;

            await transporter.sendMail({
                from: process.env.EMAIL_USER,
                to: user.email,
                subject: "Withdrawal Successful",
                html: `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
                        <h2 style="color: #2c3e50; text-align: center;">Withdrawal Completed</h2>
                        <p style="font-size: 16px; color: #333;">Hello <strong>${user.username}</strong>,</p>
                        <p style="font-size: 16px; color: #333;">
                            Your <strong>${method}</strong> withdrawal has been processed successfully.
                        </p>
                        <div style="margin: 20px 0; padding: 15px; background-color: #eef2f7; border-radius: 6px;">
                            <p style="font-size: 16px; margin: 0;"><strong>Amount:</strong> $${parsedAmount}</p>
                            <p style="font-size: 16px; margin: 5px 0 0;"><strong>Wallet ID:</strong><br>
                                <span style="font-family: monospace;">${address}</span>
                            </p>
                        </div>
                        <p style="font-size: 14px; color: #555;">
                            If you did not initiate this transaction or believe there is an issue, please contact our support team immediately.
                        </p>
                        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
                        <p style="font-size: 14px; color: #777;">
                            Best regards,<br>
                            <strong> Investment Support Team</strong>
                        </p>
                    </div>
                `

            });

            await Notification.create({ username, role: "user", message: `Successful Withdrawal of $${parsedAmount} via ${method} was approved.` });
            await Notification.create({ username, role: "admin", message: `User ${username} withdrawal of $${parsedAmount} via ${method} was approved.` });

        } else if (type === "Investment") {
            // Validate required fields
            if (!id || !username || !amount || !type || !method) {
                await t.rollback();
                return res.status(400).json({ message: "All fields are required." });
            }
            transRow.status = "completed";
            transRow.updatedAt = new Date();

            userAmount.total_amt = parseFloat(userAmount.total_amt) + parsedAmountAfterSlash;
            userAmount.total_inv = parseFloat(userAmount.total_inv) + parsedAmountAfterSlash;
            userAmount.active_inv = parseFloat(userAmount.active_inv) - parsedAmount;

            adminsAmount.total_amt = parseFloat(adminsAmount.total_amt) + parsedAmountAfterSlash;
            adminsAmount.total_inv = parseFloat(adminsAmount.total_inv) + parsedAmountAfterSlash;
            adminsAmount.active_inv = parseFloat(adminsAmount.active_inv) - parsedAmount;

            await transporter.sendMail({
                from: process.env.EMAIL_USER,
                to: user.email,
                subject: "Investment Profits Credited",
                html: `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
                        <h2 style="color: #2c3e50; text-align: center;">Investment Profit Credited</h2>
                        <p style="font-size: 16px; color: #333;">Dear <strong>${user.username}</strong>,</p>
                        <p style="font-size: 16px; color: #333;">
                            We are pleased to inform you that your investment of <strong>$${parsedAmount}</strong> via <strong>${method.toUpperCase()}</strong> has generated a profit of <strong>$${parsedAmountAfterSlash}</strong>.
                        </p>
                        <p style="font-size: 16px; color: #333;">
                            The profit amount has been successfully credited to your account.
                        </p>
                        <div style="margin-top: 20px; text-align: center;">
                            <span style="display: inline-block; font-size: 18px; font-weight: bold; color: #27ae60; background-color: #eafaf1; padding: 10px 20px; border-radius: 6px;">
                                +$${parsedAmountAfterSlash} Profit Added
                            </span>
                        </div>
                        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
                        <p style="font-size: 14px; color: #777;">
                            Best regards,<br>
                            <strong> Investment Support Team</strong>
                        </p>
                    </div>
                `

            });

            await Notification.create({ username, role: "user", message: `Investment of $${parsedAmount} via ${method} credited with profit.` });
            await Notification.create({ username, role: "admin", message: `User ${username}'s investment of $${parsedAmount} via ${method} was credited successfully.` });
        }

        // Finalize transaction
        await transRow.save({ transaction: t });
        await userAmount.save({ transaction: t });
        await adminsAmount.save({ transaction: t });
        await t.commit();

        res.status(200).json({
            message: "Successfully Confirmed Transaction",
            transRow
        });

    } catch (error) {
        await t.rollback();
        console.error("Error confirming transaction:", error);
        res.status(500).json({ message: "Failed to confirm transaction.", error: error.message });
    }
});

// delete deposit address
app.post("/delete-deposit", authMiddleware, async (req, res) => {
    try {
        const { id } = req.body;

        if (!id) {
            return res.status(400).json({ message: "Id Row is required!" });
        }

        const addressRow = await Deposit.findOne({ where: { id } });

        if (!addressRow) {
            return res.status(400).json({
                message: "Row not found!"
            });
        }
        await addressRow.destroy();

        res.status(200).json({
            message: "Successfully deleted row",
            addressRow
        });
    } catch (error) {
        console.error("Error deleting Address:", error);
        res.status(500).json({ message: "Failed to Delete.", error: error.message });
    }
});

// io socket connection
const userSockets = {};
const adminSockets = new Set();
io.on('connection', (socket) => {
    // Register user identity
    socket.on('register_user', (username) => {
        socket.username = username;
        if (!userSockets[username]) userSockets[username] = new Set();
        userSockets[username].add(socket);

        socket.on('disconnect', () => {
            userSockets[username]?.delete(socket);
            if (userSockets[username]?.size === 0) delete userSockets[username];
        });
    });

    // Register admin identity
    socket.on('register_admin', () => {
        adminSockets.add(socket);
        socket.isAdmin = true;

        socket.on('disconnect', () => {
            adminSockets.delete(socket);
        });
    });

    // Handle user message
    socket.on('user_message', async (data) => {
        const { username, message } = data;

        // Save to DB
        await Chat.create({
            username,
            message,
            sender: 'user',
            status: 'open'
        });

        // Send to admin panel(s)
        for (let admin of adminSockets) {
            admin.emit('new_message', {
                ...data,
                sender: 'user',
                socketId: socket.id // include sender socket id
            });
        }

        // Send to user's other devices (exclude current one)
        if (userSockets[username]) {
            for (let s of userSockets[username]) {
                if (s.id !== socket.id) {
                    s.emit('new_message', {
                        message,
                        sender: 'user',
                        username,
                        socketId: socket.id
                    });
                }
            }
        }

        // Create admin notification
        await Notification.create({
            username,
            role: "admin",
            message: `This User ${username} sent a message via the support panel.`
        });
    });

    // Handle admin message
    socket.on('admin_message', async (data) => {
        const { username, message } = data;

        // Save to DB
        await Chat.create({
            username,
            message,
            sender: 'admin',
            status: 'open'
        });

        // Send to user panel(s)
        if (userSockets[username]) {
            for (let userSocket of userSockets[username]) {
                userSocket.emit(`message_${username}`, {
                    ...data,
                    sender: 'admin',
                    socketId: socket.id
                });
            }
        }

        // Send to other admin panels (besides sender)
        for (let s of adminSockets) {
            if (s.id !== socket.id) {
                s.emit('admin_message_reflect', {
                    message,
                    username,
                    sender: 'admin',
                    socketId: socket.id
                });
            }
        }

        // Create user notification
        await Notification.create({
            username,
            role: "user",
            message: `Your message has been responded to.`
        });
    });

    // Handle chat closing
    socket.on('close_chat', async ({ username }) => {
        await Chat.destroy({ where: { username } });
        io.emit('chat_closed', { username });
    });
});


// Admin - Get list of users (open/closed)
app.get("/api/admin/chats", authMiddleware, async (req, res) => {
    try {
        const chats = await Chat.findAll({
            attributes: ['username', 'status'],
            group: ['username', 'status']
        });
        res.json(chats);
    } catch (error) {
        res.status(500).json({ message: "Error fetching chat users" });
    }
});

// Admin/User - Get chat messages with a user
app.get("/api/admin/chat/:username", authMiddleware, async (req, res) => {
    try {
        const { username } = req.params;
        const chats = await Chat.findAll({
            where: { username },
            order: [['createdAt', 'ASC']]
        });
        res.json(chats);
    } catch (error) {
        res.status(500).json({ message: "Error fetching chat messages" });
    }
});

// Get chat history for a specific user
app.get('/api/chat/:username', authMiddleware, async (req, res) => {
    const { username } = req.params;
    try {
        const chats = await Chat.findAll({
            where: { username },
            order: [['createdAt', 'ASC']]
        });
        res.json(chats);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error fetching chat history' });
    }
});

app.get('/api/notifications/:username', authMiddleware, async (req, res) => {
    const { username } = req.params;

    try {
        const notifications = await Notification.findAll({
            where: { username, role: "user", isRead: false },
            order: [['createdAt', 'DESC']],
        });
        const adminNotifications = await Notification.findAll({
            where: { role: "admin", isRead: false },
            order: [['createdAt', 'DESC']],
        });

        res.json({
            count: notifications.length,
            notifications,
            adminCount: adminNotifications.length,
            adminNotifications,
        });
    } catch (error) {
        console.error('Error fetching notifications:', error);
        res.status(500).json({ error: 'Failed to fetch notifications.' });
    }
});

app.post('/api/notifications/mark-read/:username', authMiddleware, async (req, res) => {
    const { username } = req.params;

    try {
        await Notification.update({ isRead: true }, {
            where: { username, role: "user" }
        });

        res.status(200).json({ message: 'Marked all as read.' });
    } catch (error) {
        console.error('Error marking notifications as read:', error);
        res.status(500).json({ error: 'Failed to mark notifications as read.' });
    }
});

app.post('/api/notifications/mark-read/', authMiddleware, async (req, res) => {
    const { username } = req.params;

    try {
        await Notification.update({ isRead: true }, {
            where: { role: "admin" }
        });

        res.status(200).json({ message: 'Marked all as read.' });
    } catch (error) {
        console.error('Error marking notifications as read:', error);
        res.status(500).json({ error: 'Failed to mark notifications as read.' });
    }
});


const PORT = process.env.PORT || 5000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${PORT}/`);
});
