# CampusCoin Backend

This is the backend for the CampusCoin application.

## How to Run the Server

1.  Install dependencies:
    ```bash
    npm install
    ```
2.  Run the development server:
    ```bash
    npm run dev
    ```

The server will start on `http://localhost:5000`.

## Environment Variables

Create a `.env` file in the root directory and add the following environment variables:

```
PORT=5000
MONGO_URI=mongodb+srv://{username}:{password}@cluster0.djx12yv.mongodb.net/Cluster0?retryWrites=true&w=majority
JWT_SECRET=supersecretkey

GANACHE_URL=http://127.0.0.1:7545
INFURA_PROJECT_ID={infura id}
NETWORK=ganache

EMAIL_USER= {email}
EMAIL_PASS={password}

New dependency: Recharts
