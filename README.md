# Sahulat

Sahulat is a MERN + Socket.IO everyday-services marketplace. It includes customer/provider/admin roles, provider document applications, booking lifecycle history, wallet payments, notifications, and an admin summary dashboard.

## Demo accounts

- Admin: `admin@sahulat.pk` / `Admin@123`
- Customer: `customer@sahulat.pk` / `Customer@123`
- Provider: `provider@sahulat.pk` / `Provider@123`

## Seed data

The seed script loads the Sahulat Data Pack service catalogue and 30 synthetic providers. Set `SAHULAT_DATA_DIR` to a custom clean-data folder if it is not in the standard Downloads location.

```powershell
cd server
npm run seed
npm start
```

```powershell
cd client
npm run dev
```

The app runs at `http://localhost:3000` and the API at `http://localhost:5000`.

## AI declaration

This project was built with assistance from Copilot SDK in VS Code. Core implementation and code were reviewed locally before submission.

## Requirements

- Node.js and npm
- MongoDB connection string

## Run the backend

```powershell
cd server
Copy-Item .env.example .env
```

Set `MONGO_URI` and a private `JWT_SECRET` in `server/.env`, then run:

```powershell
npm install
npm run dev
```

The API starts at `http://localhost:5000`.

## Run the frontend

In another terminal:

```powershell
cd client
npm install
npm run dev
```

Open `http://localhost:3000`. To use a non-default API address, set
`NEXT_PUBLIC_API_URL` in `client/.env.local`.

## Deploy the backend and frontend

1. In Render, create a Blueprint from this repository. Render reads `render.yaml`
   and asks for `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`, and `ADMIN_INVITE_CODE`.
   Set `CLIENT_URL` to the deployed Vercel frontend URL. Keep the other values
   private; do not commit them to the repository.
2. After Render deploys the service, copy its public URL (for example,
   `https://sahulat-api.onrender.com`).
3. In Vercel, add `NEXT_PUBLIC_API_URL` with that Render URL, without a trailing
   slash, for each environment you deploy. Redeploy the frontend so the value is
   included in the build.

## Features

- User registration, login, and logout
- Create and search categorized posts
- Add comments to posts
- Delete your own posts and comments
- View your profile and posts
