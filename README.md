# VyapaarAI – Agentic AI Operations Copilot

**Tagline:** *Your AI Business Assistant – From Enquiry to Order.*

VyapaarAI is a multi-business agentic AI operations platform for Indian micro and small businesses, automating:

**Customer Enquiry → Inventory Check → Quotation → Owner Approval → Customer Acceptance → Order Creation → Stock Update → Customer Notification**

---

## Architecture Overview

- **Frontend:** React 19, Vite, JavaScript, Tailwind CSS v4, Lucide React, Socket.IO Client
- **Backend:** Node.js, Express.js, Mongoose (MongoDB Atlas), Socket.IO, JWT + bcryptjs
- **Agentic AI:** LangGraph.js (`@langchain/langgraph`) Main Orchestrator + 5 Specialized Agents powered by Google Gemini API (`@google/generative-ai`) with a clearly-labelled Demo AI Mode fallback when `GEMINI_API_KEY` is omitted.

---

## Environment Configuration

Copy the example environment files before starting:

### 1. `backend/.env` (from `backend/.env.example`)
Provide your credentials:
- `MONGODB_URI`: Your MongoDB Atlas connection string (`mongodb+srv://...`).
- `JWT_SECRET`: Strong random secret string for owner JWT tokens.
- `GEMINI_API_KEY`: Your Google Gemini API key (optional — if omitted, VyapaarAI runs in clearly-labelled **Demo AI Mode**).
- `DEMO_MEMORY_DB`: Set to `true` (default) to allow automatic in-memory MongoDB demo fallback when `MONGODB_URI` is blank, or `false` to strictly require `MONGODB_URI`.

### 2. `frontend/.env` (from `frontend/.env.example`)
- `VITE_API_URL=http://localhost:5000`
- `VITE_SOCKET_URL=http://localhost:5000`

---

## Running Locally

### Start the Backend
```bash
cd backend
npm run dev
```
The backend starts on `http://localhost:5000` and automatically seeds the 3 sample businesses (`ABC Mobile Store`, `Fashion Hub`, `Fresh Mart`), 7 categories, 16 products, and sample workflows if the database is empty.

### Start the Frontend
```bash
cd frontend
npm run dev
```
The frontend starts on `http://localhost:5173`.

### Run Automated Integration Tests
```bash
cd backend
npm test
```

---

## Demo Accounts (Seeded Automatically)

| Business | `businessId` | Owner Email | Password |
|---|---|---|---|
| ABC Mobile Store | `abc-mobile-store` | `rajesh@abcmobile.in` | `DemoPassword123!` |
| Fashion Hub | `fashion-hub` | `priya@fashionhub.in` | `DemoPassword123!` |
| Fresh Mart | `fresh-mart` | `amit@freshmart.in` | `DemoPassword123!` |

### End-to-End Demo Flow
1. Open `http://localhost:5173` and select **ABC Mobile Store**.
2. Submit the enquiry: `"I need 10 wireless earphones. Can you deliver tomorrow?"`
3. Open **Owner Login** (`rajesh@abcmobile.in`) → **Approval Centre** and approve the generated `₹5,000` quotation (notice no order is created yet).
4. Open the customer's secure quotation link (`/quote/:token`) and click **Accept Quotation & Place Order**.
5. Observe atomic stock update (`Wireless Earphones` stock reduces from `15` to `5`), order creation, live Socket.IO updates in **AI Activity Centre**, and order tracking (`/track/:token`).
