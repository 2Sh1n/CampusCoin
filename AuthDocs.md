# User Authentication API Documentation

This document outlines the available endpoints for user authentication.

---

## Data Model

The **User** model includes the following fields:

- `first_name`
- `middle_name` (optional, default: `null`)
- `last_name`
- `suffix` (optional, default: `null`)
- `email`
- `password`
- `role`
- `isVerified`
- Temporary fields for verification and password reset:
  - `verificationCode`
  - `verificationCodeExpires`
  - `resetCode`
  - `resetCodeExpires`

### Enums

- **suffixEnum**: `"Jr"`, `"Sr"`, `"II"`, `"III"`, `"IV"`, `"V"`, `"MD"`, `"PhD"`, `"Esq"`, `"CPA"`, `"DDS"`
- **role**: `"student"`, `"admin"`, `"seller"`

---

## Endpoints

### Register

**Endpoint:** `POST /api/auth/register`  
**Description:** Creates a new user.

**Request Body:**
```json
{
  "first_name": "jane",
  "middle_name": "ann",
  "last_name": "doe",
  "suffix": "",
  "email": "jane.doe@example.com",
  "password": "securePassword456",
  "role": "seller"
}
```

**Success Response:** `201 Created`
```json
{
  "message": "User registered successfully. Please check your email for the verification code."
}
```

**Error Response:** `400 Bad Request`
```json
{
  "message": "User already exists"
}
```

---

### Login

**Endpoint:** `POST /api/auth/login`  
**Description:** Authenticates a user and provides a JWT token.

**Request Body:**
```json
{
  "email": "john.doe@example.com",
  "password": "password123"
}
```

**Success Response:** `200 OK`
```json
{
  "message": "Login successful",
  "token": "your_jwt_token_here"
}
```

**Error Response:** `400 Bad Request`
```json
{
  "message": "User not found"
}
```

---

### Verify Email

**Endpoint:** `POST /api/auth/verify`  
**Description:** Verifies a user's email with a code.

**Request Body:**
```json
{
  "email": "john.doe@example.com",
  "code": "123456"
}
```

**Success Response:** `200 OK`
```json
{
  "message": "Email verified successfully"
}
```

**Error Response:** `400 Bad Request`
```json
{
  "message": "Invalid verification code"
}
```

---

### Resend Verification Code

**Endpoint:** `POST /api/auth/resend`  
**Description:** Sends a new verification code to the user's email.

**Request Body:**
```json
{
  "email": "john.doe@example.com"
}
```

**Success Response:** `200 OK`
```json
{
  "message": "Verification code resent. Please check your email."
}
```

**Error Response:** `400 Bad Request`
```json
{
  "message": "User not found"
}
```

---

### Logout

**Endpoint:** `POST /api/auth/logout`  
**Description:** Invalidates the user's token. Requires authentication.

**Request Header:**  
`Authorization: Bearer <your_jwt_token>`

**Success Response:** `200 OK`
```json
{
  "message": "Logout successful"
}
```

**Error Response:** `400 Bad Request`
```json
{
  "message": "User not found"
}
```

---

### Reset Password (for logged-in users)

**Endpoint:** `POST /api/auth/reset-password`  
**Description:** Allows a logged-in user to change their password. Requires authentication.

**Request Header:**  
`Authorization: Bearer <your_jwt_token>`

**Request Body:**
```json
{
  "currentPassword": "oldPassword123",
  "newPassword": "newPassword123",
  "confirmNewPassword": "newPassword123"
}
```

**Success Response:** `200 OK`
```json
{
  "message": "Password reset successful. Please log in again."
}
```

**Error Response:** `400 Bad Request`
```json
{
  "message": "Current password is incorrect"
}
```

---

### Request Password Reset (Forgot Password)

**Endpoint:** `POST /api/auth/forgot-password`  
**Description:** Sends a password reset code to a user's email.

**Request Body:**
```json
{
  "email": "john.doe@example.com"
}
```

**Success Response:** `200 OK`
```json
{
  "message": "Password reset code sent to email."
}
```

**Error Response:** `400 Bad Request`
```json
{
  "message": "User not found"
}
```

---

### Verify Reset Code

**Endpoint:** `POST /api/auth/verify-reset-code`  
**Description:** Verifies a password reset code.

**Request Body:**
```json
{
  "email": "john.doe@example.com",
  "code": "654321"
}
```

**Success Response:** `200 OK`
```json
{
  "message": "Reset code verified. You can now reset your password."
}
```

**Error Response:** `400 Bad Request`
```json
{
  "message": "Invalid or expired reset code"
}
```

---

### Reset Forgotten Password

**Endpoint:** `POST /api/auth/reset-forgot-password`  
**Description:** Resets the password using the code and new password.

**Request Body:**
```json
{
  "email": "john.doe@example.com",
  "code": "654321",
  "newPassword": "newPassword123",
  "confirmPassword": "newPassword123"
}
```

**Success Response:** `200 OK`
```json
{
  "message": "Password reset successful. Please log in again."
}
```

**Error Response:** `400 Bad Request`
```json
{
  "message": "Passwords do not match"
}
```
