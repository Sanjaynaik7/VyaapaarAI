import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Business } from '../models/Business.js';
import { signOwnerToken, requireOwnerAuth } from '../middleware/auth.js';

const router = express.Router();

const registerSchema = z.object({
  ownerName: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  businessName: z.string().min(2).max(100),
  categories: z.array(z.string().min(1)).min(1),
  location: z.string().min(2).max(120),
  phone: z.string().optional().default(''),
  tagline: z.string().optional().default(''),
  description: z.string().optional().default(''),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function slugifyBusinessId(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid registration details', details: parsed.error.flatten() });
    }

    const { ownerName, email, password, businessName, categories, location, phone, tagline, description } =
      parsed.data;

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    let baseSlug = slugifyBusinessId(businessName) || 'vyapaar-store';
    let businessId = baseSlug;
    let counter = 1;
    while (await Business.exists({ businessId })) {
      businessId = `${baseSlug}-${counter++}`;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: ownerName,
      email: email.toLowerCase(),
      passwordHash,
      role: 'owner',
      businessId,
    });

    const business = await Business.create({
      businessId,
      name: businessName,
      tagline: tagline || `Welcome to ${businessName}`,
      description: description || `${businessName} located in ${location}.`,
      categories: categories.map((c) => c.toLowerCase()),
      location,
      phone,
      email: email.toLowerCase(),
      status: 'open',
      isFeatured: false,
      isPopular: false,
      popularityScore: 60,
      ownerId: user._id,
    });

    const token = signOwnerToken(user);
    return res.status(201).json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        businessId: user.businessId,
      },
      business,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide a valid email and password.' });
    }

    const { email, password } = parsed.data;
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const business = await Business.findOne({ businessId: user.businessId }).lean();
    const token = signOwnerToken(user);

    return res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        businessId: user.businessId,
      },
      business,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireOwnerAuth, async (req, res, next) => {
  try {
    const business = await Business.findOne({ businessId: req.businessId }).lean();
    return res.json({ user: req.user, business });
  } catch (err) {
    return next(err);
  }
});

router.get('/demo-accounts', async (req, res) => {
  res.json({
    accounts: [
      {
        businessId: 'abc-mobile-store',
        businessName: 'ABC Mobile Store',
        category: 'Electronics & Mobile',
        ownerName: 'Rajesh Sharma',
        email: 'rajesh@abcmobile.in',
        password: 'DemoPassword123!',
      },
      {
        businessId: 'fashion-hub',
        businessName: 'Fashion Hub',
        category: 'Clothing and Fashion',
        ownerName: 'Priya Nair',
        email: 'priya@fashionhub.in',
        password: 'DemoPassword123!',
      },
      {
        businessId: 'fresh-mart',
        businessName: 'Fresh Mart',
        category: 'Grocery and Food',
        ownerName: 'Amit Kulkarni',
        email: 'amit@freshmart.in',
        password: 'DemoPassword123!',
      },
    ],
  });
});

export default router;
