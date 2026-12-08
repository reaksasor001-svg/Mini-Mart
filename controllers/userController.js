const bcrypt = require("bcryptjs");
const fs = require("fs");
const mongoose = require("mongoose");
const path = require("path");
const jwt = require("jsonwebtoken");
const User = require("../public/User");

const EMPLOYEE_ROLES = ["admin", "cashier", "stock_staff", "owner"];
const USER_FIELDS = "fullName email role isActive createdAt updatedAt";
const BCRYPT_ROUNDS = 12;
const AVATAR_DIRECTORY = path.join(__dirname, "..", "uploads", "avatars");
const AVATAR_URL_PREFIX = "/uploads/avatars/";

function validateEmployee(body, requirePassword) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const fullName = typeof input.fullName === "string" ? input.fullName.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const role = input.role;
  const values = { fullName, email, role };

  if (!fullName || fullName.length > 120) {
    return { error: "Full name is required and must be 120 characters or fewer." };
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }
  if (!EMPLOYEE_ROLES.includes(role)) {
    return { error: "Role must be admin, cashier, stock_staff, or owner." };
  }

  const password = input.password;
  if (requirePassword || (password !== undefined && password !== "")) {
    const passwordError = validatePassword(password);
    if (passwordError) return { error: passwordError };
    values.passwordHash = null;
  }
  return { values, password };
}

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    return "Password must be no more than 72 UTF-8 bytes.";
  }
  return null;
}

function publicEmployee(user) {
  return {
    _id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    isActive: user.isActive !== false,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function duplicateEmailResponse(error, res, next) {
  if (error && error.code === 11000 && error.keyPattern && error.keyPattern.email) {
    return res.status(409).json({ message: "An account with this email already exists." });
  }
  return next(error);
}

function isSelf(user, req) {
  return user._id.toString() === req.user._id.toString();
}

async function ensureAnotherActiveAdmin(user) {
  if (user.role !== "admin" || user.isActive === false) return true;
  const activeAdminCount = await User.countDocuments({
    role: "admin",
    isActive: { $ne: false },
  });
  return activeAdminCount > 1;
}

function invalidId(id) {
  return !mongoose.Types.ObjectId.isValid(id);
}

function publicProfile(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone || "",
    role: user.role,
    avatar: user.avatar || "",
  };
}

function validateProfile(body) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const fullName = typeof input.fullName === "string" ? input.fullName.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  if (!fullName || fullName.length > 120) {
    return { error: "Full name is required and must be 120 characters or fewer." };
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }
  if (phone.length > 32) return { error: "Phone must be 32 characters or fewer." };
  return { values: { fullName, email, phone } };
}

function validAvatarSignature(filePath) {
  return fs.promises.readFile(filePath).then((contents) => {
    const extension = path.extname(filePath).toLowerCase();
    if (extension === ".jpg" || extension === ".jpeg") {
      return contents.length >= 3 && contents[0] === 0xff && contents[1] === 0xd8 && contents[2] === 0xff;
    }
    if (extension === ".png") {
      return contents.length >= 8 && contents.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
    return extension === ".webp"
      && contents.length >= 12
      && contents.toString("ascii", 0, 4) === "RIFF"
      && contents.toString("ascii", 8, 12) === "WEBP";
  });
}

async function removeUploadedAvatar(file) {
  if (!file) return;
  try {
    await fs.promises.unlink(file.path);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

function avatarDiskPath(avatarUrl) {
  if (typeof avatarUrl !== "string" || !avatarUrl.startsWith(AVATAR_URL_PREFIX)) return null;
  const filename = avatarUrl.slice(AVATAR_URL_PREFIX.length);
  if (!/^[a-f0-9]{32}\.(?:jpg|jpeg|png|webp)$/.test(filename)) return null;
  return path.join(AVATAR_DIRECTORY, filename);
}

async function getMyProfile(req, res, next) {
  try {
    return res.json({ user: publicProfile(req.user) });
  } catch (error) {
    return next(error);
  }
}

async function updateMyProfile(req, res, next) {
  let saved = false;
  try {
    const { values, error } = validateProfile(req.body);
    if (error) {
      await removeUploadedAvatar(req.file);
      return res.status(400).json({ message: error });
    }
    const emailInUse = await User.findOne({
      email: values.email,
      _id: { $ne: req.user._id },
    }).select("_id");
    if (emailInUse) {
      await removeUploadedAvatar(req.file);
      return res.status(409).json({ message: "An account with this email already exists." });
    }
    if (req.file && !(await validAvatarSignature(req.file.path))) {
      await removeUploadedAvatar(req.file);
      return res.status(400).json({ message: "Avatar file content must be JPG, PNG, or WebP." });
    }

    const previousAvatar = req.user.avatar;
    req.user.fullName = values.fullName;
    req.user.email = values.email;
    req.user.phone = values.phone;
    if (req.file) req.user.avatar = `${AVATAR_URL_PREFIX}${req.file.filename}`;
    await req.user.save();
    saved = true;

    let warning;
    const previousAvatarPath = req.file ? avatarDiskPath(previousAvatar) : null;
    if (previousAvatarPath) {
      try {
        await fs.promises.unlink(previousAvatarPath);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") warning = "Profile saved, but the previous avatar file could not be removed.";
      }
    }
    return res.json({ user: publicProfile(req.user), ...(warning ? { warning } : {}) });
  } catch (error) {
    if (req.file && !saved) {
      try {
        await removeUploadedAvatar(req.file);
      } catch (cleanupError) {
        return next(cleanupError);
      }
    }
    if (error.code === 11000 && error.keyPattern && error.keyPattern.email) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }
    return next(error);
  }
}

async function changeMyPassword(req, res, next) {
  try {
    const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
    const newPassword = req.body?.newPassword;
    const passwordError = validatePassword(newPassword);
    if (!currentPassword) return res.status(400).json({ message: "Current password is required." });
    if (passwordError) return res.status(400).json({ message: passwordError });

    const user = await User.findById(req.user._id).select("+passwordHash");
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      return res.status(400).json({ message: "Current password is incorrect." });
    }
    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    const token = jwt.sign({
      sub: user._id.toString(),
      tokenVersion: user.tokenVersion,
    }, process.env.JWT_SECRET, { expiresIn: "8h" });
    return res.json({ user: publicProfile(user), token });
  } catch (error) {
    return next(error);
  }
}

async function listEmployees(_req, res, next) {
  try {
    const users = await User.find({ role: { $in: EMPLOYEE_ROLES } })
      .select(USER_FIELDS)
      .sort({ fullName: 1 })
      .lean();
    return res.json({ employees: users.map(publicEmployee) });
  } catch (error) {
    return next(error);
  }
}

async function createEmployee(req, res, next) {
  try {
    const { values, password, error } = validateEmployee(req.body, true);
    if (error) return res.status(400).json({ message: error });
    values.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await User.create({ ...values, isActive: true });
    return res.status(201).json({ employee: publicEmployee(user) });
  } catch (error) {
    return duplicateEmailResponse(error, res, next);
  }
}

async function updateEmployee(req, res, next) {
  try {
    if (invalidId(req.params.id)) return res.status(400).json({ message: "Invalid employee ID." });
    const user = await User.findById(req.params.id);
    if (!user || !EMPLOYEE_ROLES.includes(user.role)) {
      return res.status(404).json({ message: "Employee not found." });
    }

    const { values, password, error } = validateEmployee(req.body, false);
    if (error) return res.status(400).json({ message: error });
    if (isSelf(user, req) && values.role !== user.role) {
      return res.status(409).json({ message: "You cannot change your own administrator role." });
    }
    if (user.role === "admin" && values.role !== "admin" && !(await ensureAnotherActiveAdmin(user))) {
      return res.status(409).json({ message: "The last active administrator cannot be demoted." });
    }

    user.fullName = values.fullName;
    user.email = values.email;
    user.role = values.role;
    if (password) {
      user.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
    await user.save();
    return res.json({ employee: publicEmployee(user) });
  } catch (error) {
    return duplicateEmailResponse(error, res, next);
  }
}

async function setEmployeeStatus(req, res, next) {
  try {
    if (invalidId(req.params.id)) return res.status(400).json({ message: "Invalid employee ID." });
    if (typeof req.body?.isActive !== "boolean") {
      return res.status(400).json({ message: "isActive must be a boolean." });
    }
    const user = await User.findById(req.params.id);
    if (!user || !EMPLOYEE_ROLES.includes(user.role)) {
      return res.status(404).json({ message: "Employee not found." });
    }
    if (isSelf(user, req) && !req.body.isActive) {
      return res.status(409).json({ message: "You cannot deactivate your own account." });
    }
    if (user.isActive !== false && !req.body.isActive && !(await ensureAnotherActiveAdmin(user))) {
      return res.status(409).json({ message: "The last active administrator cannot be deactivated." });
    }
    user.isActive = req.body.isActive;
    await user.save();
    return res.json({ employee: publicEmployee(user) });
  } catch (error) {
    return next(error);
  }
}

async function resetEmployeePassword(req, res, next) {
  try {
    if (invalidId(req.params.id)) return res.status(400).json({ message: "Invalid employee ID." });
    const passwordError = validatePassword(req.body?.password);
    if (passwordError) return res.status(400).json({ message: passwordError });
    const user = await User.findById(req.params.id);
    if (!user || !EMPLOYEE_ROLES.includes(user.role)) {
      return res.status(404).json({ message: "Employee not found." });
    }
    user.passwordHash = await bcrypt.hash(req.body.password, BCRYPT_ROUNDS);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    return res.json({ message: "Password reset successfully." });
  } catch (error) {
    return next(error);
  }
}

async function deleteEmployee(req, res, next) {
  try {
    if (invalidId(req.params.id)) return res.status(400).json({ message: "Invalid employee ID." });
    const user = await User.findById(req.params.id);
    if (!user || !EMPLOYEE_ROLES.includes(user.role)) {
      return res.status(404).json({ message: "Employee not found." });
    }
    if (isSelf(user, req)) {
      return res.status(409).json({ message: "You cannot delete your own account." });
    }
    if (!(await ensureAnotherActiveAdmin(user))) {
      return res.status(409).json({ message: "The last active administrator cannot be deleted." });
    }
    await user.deleteOne();
    return res.json({ message: "Employee deleted." });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listEmployees,
  createEmployee,
  updateEmployee,
  setEmployeeStatus,
  resetEmployeePassword,
  deleteEmployee,
  getMyProfile,
  updateMyProfile,
  changeMyPassword,
};