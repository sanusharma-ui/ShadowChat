# ShadowChat

ShadowChat is a real-time messaging application built with React, Firebase Authentication, MongoDB, Express and Socket.IO. It supports direct and group conversations, sharing files and voice notes, and one-to-one voice and video calls.

## Features

- Firebase email/password and Google sign-in, account verification and password reset.
- Direct messages and groups, typing indicators, presence, reactions, replies, editing and deletion.
- File uploads and voice notes, plus one-to-one WebRTC audio and video calls.
- Dark-first responsive interface with an optional light theme.

## Project layout

```text
frontend/    React + Vite application
backend/     Express API, MongoDB models and Socket.IO server
docs/        Deployment and call verification notes
```

## Local setup

Prerequisites: Node.js and npm, a MongoDB database, and a Firebase project. Enable Email/Password and Google authentication in Firebase and configure the appropriate authorized domains.

1. Install dependencies in each application:

   ```sh
   npm --prefix backend install
   npm --prefix frontend install
   ```

2. Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`. Set `MONGODB_URI` and Firebase Admin credentials on the backend; set the Firebase web app configuration on the frontend. The backend supports either the three `FIREBASE_*` service-account values or application-default credentials. Keep service-account credentials and `.env` files private.
3. Start both services in separate terminals:

   ```sh
   npm --prefix backend run dev
   npm --prefix frontend run dev
   ```

4. Open `http://localhost:5173`. The API defaults to `http://localhost:3000/api`; its health endpoint is `/api/health`. If using different origins, update the frontend URLs and backend `CLIENT_ORIGINS` accordingly.

The root `package.json` belongs to an older server layout; use the scripts in `frontend/` and `backend/` above.

## Calls and deployment

Calls require microphone/camera permissions and HTTPS outside localhost. STUN is included, but a TURN relay may be needed across restrictive networks. Configure TURN on the backend and follow [calling deployment and verification](docs/calling.md) for relay setup, single-process limitations and device checks.

Uploads use the backend's local `uploads/` directory by default; plan persistent storage for deployment. Firebase authentication protects API access, but the application does not implement end-to-end encrypted messaging. Configure trusted origins, credentials and HTTPS for your deployment.

## Checks

```sh
npm --prefix frontend run build
npm --prefix frontend run test:calls
npm --prefix backend run check
npm --prefix backend run test:calls
```

Optional browser call tests require Playwright and Chromium separately; see [the calling guide](docs/calling.md).

## License

See [LICENCE](LICENCE).
