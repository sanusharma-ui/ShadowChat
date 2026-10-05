const express = require("express");
const { protect } = require("../middlewares/auth");
const env = require("../config/env");
const { getIceConfiguration } = require("../services/call.service");

const router = express.Router();
router.use(protect);
router.get("/ice-servers", (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    res.json({ success: true, data: getIceConfiguration(env.turn, String(req.user._id)) });
  } catch (error) { next(error); }
});
module.exports = router;
