'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('../config/env');
const { ROLES, ACCOUNT_STATUS } = require('../constants');

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
      maxlength: 120,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.STUDENT,
      immutable: true,
    },
    accountStatus: {
      type: String,
      enum: Object.values(ACCOUNT_STATUS),
      default: ACCOUNT_STATUS.ACTIVE,
      index: true,
    },
    // Lightweight relational keys referencing the SQLite institution registry
    institutionCode: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 30,
      default: null,
      index: true,
    },
    departmentCode: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 20,
      default: null,
    },
    studentRollNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 40,
      default: null,
    },
    isInstitutionVerified: {
      type: Boolean,
      default: false,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 20,
      default: null,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    yearOfStudy: {
      type: Number,
      min: 1,
      max: 6,
      default: null,
    },
    trustScore: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
    },
    trustBreakdown: {
      completedReturns: { type: Number, default: 0 },
      onTimeReturns: { type: Number, default: 0 },
      overdueCount: { type: Number, default: 0 },
      verifiedDisputesAgainst: { type: Number, default: 0 },
      averageRating: { type: Number, default: 0 },
      reviewCount: { type: Number, default: 0 },
      lastCalculatedAt: { type: Date, default: null },
    },
    // Incremented on logout/suspension to revoke existing JWTs immediately
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
      select: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.tokenVersion;
        return ret;
      },
    },
  }
);

userSchema.index({ institutionCode: 1, departmentCode: 1 });
userSchema.index({ role: 1, accountStatus: 1 });

userSchema.statics.hashPassword = (plainPassword) =>
  bcrypt.hash(plainPassword, config.bcryptSaltRounds);

userSchema.methods.comparePassword = function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.methods.toPublicProfile = function toPublicProfile() {
  return {
    _id: this._id,
    fullName: this.fullName,
    role: this.role,
    institutionCode: this.institutionCode,
    departmentCode: this.departmentCode,
    yearOfStudy: this.yearOfStudy,
    bio: this.bio || '',
    isInstitutionVerified: this.isInstitutionVerified,
    trustScore: this.trustScore ?? 50,
    trustBreakdown: this.trustBreakdown || null,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
