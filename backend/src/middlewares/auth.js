const { getAuth } = require("../config/firebase");
const HttpError = require("../utils/httpError");
const { syncUserFromFirebase } = require("../services/auth.service");
const env = require("../config/env");

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization || "";
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  if (typeof req.headers["x-firebase-token"] === "string") {
    return req.headers["x-firebase-token"].trim();
  }
  return "";
}

async function protect(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) return next(new HttpError(401, "Authentication token is missing"));

  try {
    const decoded = await getAuth().verifyIdToken(token, env.checkRevokedTokens);
    const user = await syncUserFromFirebase(decoded);

    req.idToken = token;
    req.firebaseUser = decoded;
    req.user = user;
    return next();
  } catch {
    return next(new HttpError(401, "Invalid or expired authentication token"));
  }
}

module.exports = {
  protect,
  extractBearerToken
};
