const test = require("node:test");
const assert = require("node:assert/strict");
const User = require("../src/models/User");
const { updateMe, searchUsers } = require("../src/controllers/users.controller");
const { generateUniqueUsername } = require("../src/services/auth.service");

function invoke(handler, req) {
  return new Promise((resolve, reject) => {
    handler(req, { json: resolve }, reject);
  });
}

test("long generated usernames leave room for a collision suffix", async () => {
  const original = User.exists;
  try {
    User.exists = async ({ username }) => username === "abcdefghijklmnopqrstuvwx";
    assert.equal(await generateUniqueUsername("abcdefghijklmnopqrstuvwx"), "abcdefghijklmnopqrstuv_1");
  } finally { User.exists = original; }
});

test("profile username is normalized and a taken name is rejected", async () => {
  const findOne = User.findOne;
  const update = User.findByIdAndUpdate;
  try {
    User.findOne = () => ({ select: async () => null });
    User.findByIdAndUpdate = async (id, changes) => changes.$set;
    const req = { user: { _id: "self" }, body: { username: " Alice " } };
    assert.equal((await invoke(updateMe, req)).data.username, "alice");
    User.findOne = () => ({ select: async () => ({ _id: "other" }) });
    await assert.rejects(invoke(updateMe, req), { statusCode: 409 });
    User.findOne = () => ({ select: async () => null });
    User.findByIdAndUpdate = async () => { throw { code: 11000, keyPattern: { username: 1 } }; };
    await assert.rejects(invoke(updateMe, req), { statusCode: 409 });
    await assert.rejects(invoke(updateMe, { ...req, body: { username: "" } }), { statusCode: 400 });
  } finally { User.findOne = findOne; User.findByIdAndUpdate = update; }
});

test("username search accepts a leading at sign", async () => {
  const original = User.find;
  try {
    User.find = (query) => {
      assert.ok(query.$or[1].username.test("alice"));
      assert.equal(query.$or[1].username.test("bob"), false);
      return { limit: () => ({ select: async () => [] }) };
    };
    await invoke(searchUsers, { user: { _id: "self" }, query: { q: "@Alice" } });
  } finally { User.find = original; }
});
