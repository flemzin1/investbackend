Investment Backend API Documentation

Base URL:
http://localhost:5000

Authentication

POST /login: Login and get access token

POST /refresh: Refresh access token

Users

GET /user_data: Get logged-in user's data

POST /add-user: Create a new user

POST /update-user: Update user status

POST /delete-user: Delete a user

Deposits

GET /get-deposit: Get all deposit methods

POST /add-deposit: Add deposit address

POST /update-deposit: Update deposit address

POST /delete-deposit: Delete deposit address

Transactions

POST /process-deposit: Submit deposit transaction

POST /confirm-Trans: Approve transaction

POST /delete-Trans: Reject transaction

Investments

GET /get-invest-offers: Get investment plans

POST /invest: Submit an investment

POST /update-invest: Update investment plan

Withdrawals

POST /withdraw: Submit a withdrawal

POST /send-verification-email: Send OTP for withdrawal

Chat & Support

Socket.IO: Real-time chat between users and admins (connect via register_user/register_admin)

GET /api/admin/chats: Admin: Get chat list

GET /api/chat/:username: Get user’s chat history

Notifications

GET /api/notifications/:username: Get unread notifications

POST /api/notifications/mark-read/:username: Mark user notifications as read

POST /api/notifications/mark-read: Mark admin notifications as read

Note:

All sensitive routes are protected by JWT.

Socket.IO is used for real-time messaging and notifications.
