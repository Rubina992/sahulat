# Sahulat

Sahulat is a community app where users can register, share posts, search posts, and comment.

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

## Features

- User registration, login, and logout
- Create and search categorized posts
- Add comments to posts
- Delete your own posts and comments
- View your profile and posts
