import express from 'express';
import mongoose from 'mongoose';
import authMiddleware, { adminAuth, optionalAuth } from '../middleware/authMiddleware.js';
import LostFoundItem from '../models/LostFoundItem.js';
import LostFoundResponse from '../models/LostFoundResponse.js';
import User from '../models/User.js';

const router = express.Router();

const ITEM_TYPES = ['Lost', 'Found'];
const ITEM_CATEGORIES = ['Electronics', 'Clothing', 'Documents', 'Keys', 'Books', 'Accessories', 'Other'];
const ITEM_STATUSES = ['Open', 'Returned', 'Closed'];
const RESPONSE_STATUSES = ['Contacted', 'Declined', 'Withdrawn'];

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const getUserId = (req) => req.user?.userId || req.user?._id;

const getStudent = async (req) => {
  const userId = getUserId(req);
  if (!mongoose.Types.ObjectId.isValid(userId)) return null;
  return User.findById(userId)
    .select('fullName username email phone mobileNumber')
    .lean();
};

const formatItem = (item) => ({
  id: item._id.toString(),
  type: item.type,
  title: item.title,
  category: item.category,
  description: item.description,
  location: item.location,
  dateOccurred: item.dateOccurred,
  status: item.status,
  posterName: item.posterName,
  createdAt: item.createdAt,
  returnedAt: item.returnedAt
});

const formatResponse = (response, includeContact = false) => ({
  id: response._id.toString(),
  message: response.message,
  status: response.status,
  responderName: response.responderId?.fullName || response.responderId?.username || 'Resident student',
  createdAt: response.createdAt,
  ...(includeContact && response.shareContact
    ? { contactInfo: { email: response.contactEmail, phone: response.contactPhone } }
    : {})
});

const invalidId = (id) => !mongoose.Types.ObjectId.isValid(id);

router.get('/', optionalAuth, async (req, res) => {
  try {
    const { type, status = 'Open', search, limit = 50 } = req.query;
    if (type && !ITEM_TYPES.includes(type)) {
      return res.status(400).json({ message: 'Type must be Lost or Found.' });
    }
    if (status !== 'All' && !ITEM_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Status must be Open, Returned, Closed, or All.' });
    }

    const filter = {};
    if (type) filter.type = type;
    if (status !== 'All') filter.status = status;
    if (typeof search === 'string' && search.trim()) {
      const searchExpression = new RegExp(escapeRegExp(search.trim()), 'i');
      filter.$or = [
        { title: searchExpression },
        { description: searchExpression },
        { category: searchExpression },
        { location: searchExpression }
      ];
    }

    const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 100);
    const items = await LostFoundItem.find(filter)
      .select('-__v')
      .sort({ createdAt: -1 })
      .limit(safeLimit)
      .lean();
    const total = await LostFoundItem.countDocuments(filter);
    const currentUserId = getUserId(req)?.toString();
    res.json({
      success: true,
      total,
      items: items.map((item) => ({
        ...formatItem(item),
        isOwner: Boolean(currentUserId && item.posterId.toString() === currentUserId)
      }))
    });
  } catch (error) {
    console.error('Failed to fetch lost and found items:', error);
    res.status(500).json({ message: 'Failed to fetch Lost & Found posts.' });
  }
});

router.get('/mine', authMiddleware, async (req, res) => {
  try {
    const student = await getStudent(req);
    if (!student) {
      return res.status(403).json({ message: 'A resident student account is required.' });
    }

    const items = await LostFoundItem.find({ posterId: student._id })
      .sort({ createdAt: -1 })
      .lean();
    const itemIds = items.map((item) => item._id);
    const [received, sent] = await Promise.all([
      LostFoundResponse.find({ itemId: { $in: itemIds } })
        .populate('responderId', 'fullName username')
        .sort({ createdAt: -1 })
        .lean(),
      LostFoundResponse.find({ responderId: student._id })
        .populate('itemId', 'type title status location')
        .sort({ createdAt: -1 })
        .lean()
    ]);

    const receivedByItem = new Map();
    for (const response of received) {
      const itemId = response.itemId.toString();
      const itemResponses = receivedByItem.get(itemId) || [];
      itemResponses.push(formatResponse(response, true));
      receivedByItem.set(itemId, itemResponses);
    }

    res.json({
      success: true,
      items: items.map((item) => ({
        ...formatItem(item),
        responses: receivedByItem.get(item._id.toString()) || []
      })),
      responses: sent.map((response) => ({
        ...formatResponse(response),
        responderName: student.fullName || student.username || 'Resident student',
        item: response.itemId
          ? {
              id: response.itemId._id.toString(),
              type: response.itemId.type,
              title: response.itemId.title,
              status: response.itemId.status,
              location: response.itemId.location
            }
          : null
      }))
    });
  } catch (error) {
    console.error('Failed to fetch a student Lost & Found activity:', error);
    res.status(500).json({ message: 'Failed to fetch your Lost & Found activity.' });
  }
});

router.get('/admin/all', adminAuth, async (req, res) => {
  try {
    const { type = 'All', status = 'All', search, page = 1, limit = 25 } = req.query;
    if (type !== 'All' && !ITEM_TYPES.includes(type)) {
      return res.status(400).json({ message: 'Type must be Lost, Found, or All.' });
    }
    if (status !== 'All' && !ITEM_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Status must be Open, Returned, Closed, or All.' });
    }

    const filter = {};
    if (type !== 'All') filter.type = type;
    if (status !== 'All') filter.status = status;
    if (typeof search === 'string' && search.trim()) {
      const searchExpression = new RegExp(escapeRegExp(search.trim()), 'i');
      filter.$or = [
        { title: searchExpression },
        { description: searchExpression },
        { location: searchExpression },
        { posterName: searchExpression }
      ];
    }

    const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
    const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 25, 1), 100);
    const [items, total, statusCounts, typeCounts] = await Promise.all([
      LostFoundItem.find(filter)
        .select('-__v')
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      LostFoundItem.countDocuments(filter),
      LostFoundItem.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      LostFoundItem.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }])
    ]);
    const itemIds = items.map((item) => item._id);
    const responseCounts = await LostFoundResponse.aggregate([
      { $match: { itemId: { $in: itemIds } } },
      { $group: { _id: '$itemId', count: { $sum: 1 } } }
    ]);
    const countsByItem = new Map(responseCounts.map((row) => [row._id.toString(), row.count]));
    const countMap = (rows) => Object.fromEntries(rows.map((row) => [row._id, row.count]));

    res.json({
      success: true,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
      stats: {
        total: statusCounts.reduce((sum, row) => sum + row.count, 0),
        byStatus: countMap(statusCounts),
        byType: countMap(typeCounts)
      },
      items: items.map((item) => ({
        ...formatItem(item),
        responseCount: countsByItem.get(item._id.toString()) || 0
      }))
    });
  } catch (error) {
    console.error('Failed to fetch admin Lost & Found activity:', error);
    res.status(500).json({ message: 'Failed to fetch Lost & Found activity.' });
  }
});

router.get('/admin/:id', adminAuth, async (req, res) => {
  try {
    if (invalidId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Lost & Found post ID.' });
    }
    const item = await LostFoundItem.findById(req.params.id).lean();
    if (!item) return res.status(404).json({ message: 'Lost & Found post not found.' });

    const responses = await LostFoundResponse.find({ itemId: item._id })
      .select('message status responderId createdAt')
      .populate('responderId', 'fullName username')
      .sort({ createdAt: -1 })
      .lean();
    const matchedResponse = responses.find(
      (response) => response._id.toString() === item.returnResponseId?.toString()
    );

    res.json({
      success: true,
      item: {
        ...formatItem(item),
        returnConfirmedByName: item.returnConfirmedById ? item.posterName : null,
        returnResponderName: matchedResponse?.responderId?.fullName ||
          matchedResponse?.responderId?.username || null,
        responses: responses.map((response) => ({
          id: response._id.toString(),
          message: response.message,
          status: response.status,
          responderName: response.responderId?.fullName || response.responderId?.username || 'Resident student',
          isReturnMatch: response._id.toString() === item.returnResponseId?.toString(),
          createdAt: response.createdAt
        }))
      }
    });
  } catch (error) {
    console.error('Failed to fetch admin Lost & Found post details:', error);
    res.status(500).json({ message: 'Failed to fetch Lost & Found post details.' });
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const student = await getStudent(req);
    if (!student) {
      return res.status(403).json({ message: 'A resident student account is required.' });
    }

    const { type, title, category, description, location, dateOccurred } = req.body || {};
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanDescription = typeof description === 'string' ? description.trim() : '';
    const cleanLocation = typeof location === 'string' ? location.trim() : '';
    if (!ITEM_TYPES.includes(type)) {
      return res.status(400).json({ message: 'Type must be Lost or Found.' });
    }
    if (!cleanTitle || cleanTitle.length > 120) {
      return res.status(400).json({ message: 'Title is required and must be 120 characters or fewer.' });
    }
    if (!ITEM_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Choose a valid item category.' });
    }
    if (!cleanDescription || cleanDescription.length > 1200) {
      return res.status(400).json({ message: 'Description is required and must be 1200 characters or fewer.' });
    }
    if (!cleanLocation || cleanLocation.length > 160) {
      return res.status(400).json({ message: 'Location is required and must be 160 characters or fewer.' });
    }
    const occurredAt = new Date(dateOccurred);
    if (!dateOccurred || Number.isNaN(occurredAt.getTime()) || occurredAt > new Date()) {
      return res.status(400).json({ message: 'Enter a valid date that is not in the future.' });
    }

    const item = await LostFoundItem.create({
      type,
      title: cleanTitle,
      category,
      description: cleanDescription,
      location: cleanLocation,
      dateOccurred: occurredAt,
      posterId: student._id,
      posterName: student.fullName || student.username
    });
    res.status(201).json({ success: true, item: formatItem(item) });
  } catch (error) {
    console.error('Failed to create a Lost & Found post:', error);
    res.status(500).json({ message: 'Failed to create the Lost & Found post.' });
  }
});

router.post('/:id/responses', authMiddleware, async (req, res) => {
  try {
    if (invalidId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Lost & Found post ID.' });
    }
    const student = await getStudent(req);
    if (!student) {
      return res.status(403).json({ message: 'A resident student account is required.' });
    }
    const item = await LostFoundItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Lost & Found post not found.' });
    if (item.status !== 'Open') {
      return res.status(409).json({ message: 'This post is no longer open for responses.' });
    }
    if (item.posterId.equals(student._id)) {
      return res.status(400).json({ message: 'You cannot respond to your own post.' });
    }

    const { message: rawMessage, shareContact: shouldShareContact } = req.body || {};
    const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    if (!message || message.length > 600) {
      return res.status(400).json({ message: 'Message is required and must be 600 characters or fewer.' });
    }

    const shareContact = shouldShareContact === true;
    const responseData = {
      message,
      status: 'Pending',
      shareContact,
      contactEmail: shareContact ? student.email || '' : '',
      contactPhone: shareContact ? student.mobileNumber || student.phone || '' : ''
    };
    let response = await LostFoundResponse.findOne({ itemId: item._id, responderId: student._id });
    if (response && response.status !== 'Withdrawn') {
      return res.status(409).json({ message: 'You have already responded to this post.' });
    }
    if (response) {
      Object.assign(response, responseData, { createdAt: new Date() });
      await response.save();
    } else {
      response = await LostFoundResponse.create({
        itemId: item._id,
        responderId: student._id,
        ...responseData
      });
    }

    res.status(201).json({
      success: true,
      response: formatResponse({
        ...response.toObject(),
        responderId: student
      })
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'You have already responded to this post.' });
    }
    console.error('Failed to respond to a Lost & Found post:', error);
    res.status(500).json({ message: 'Failed to send your response.' });
  }
});

router.patch('/:id/responses/:responseId', authMiddleware, async (req, res) => {
  try {
    if (invalidId(req.params.id) || invalidId(req.params.responseId)) {
      return res.status(400).json({ message: 'Invalid post or response ID.' });
    }
    const student = await getStudent(req);
    if (!student) {
      return res.status(403).json({ message: 'A resident student account is required.' });
    }
    const { status } = req.body || {};
    if (!RESPONSE_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Choose Contacted, Declined, or Withdrawn.' });
    }

    const [item, response] = await Promise.all([
      LostFoundItem.findById(req.params.id),
      LostFoundResponse.findOne({ _id: req.params.responseId, itemId: req.params.id })
        .populate('responderId', 'fullName username')
    ]);
    if (!item || !response) {
      return res.status(404).json({ message: 'Post or response not found.' });
    }
    const isOwner = item.posterId.equals(student._id);
    const isResponder = response.responderId?._id?.equals(student._id) || false;
    if (status === 'Withdrawn' ? !isResponder : !isOwner) {
      return res.status(403).json({ message: 'You cannot update this response.' });
    }
    if (response.status !== 'Pending') {
      return res.status(409).json({ message: 'Only pending responses can be updated.' });
    }

    response.status = status;
    await response.save();
    res.json({ success: true, response: formatResponse(response, isOwner) });
  } catch (error) {
    console.error('Failed to update a Lost & Found response:', error);
    res.status(500).json({ message: 'Failed to update the response.' });
  }
});

router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    if (invalidId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Lost & Found post ID.' });
    }
    const student = await getStudent(req);
    if (!student) {
      return res.status(403).json({ message: 'A resident student account is required.' });
    }
    const { status, responseId } = req.body || {};
    if (!ITEM_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Status must be Open, Returned, or Closed.' });
    }
    if (responseId && status !== 'Returned') {
      return res.status(400).json({ message: 'A response can only be selected when marking a post returned.' });
    }
    if (responseId && invalidId(responseId)) {
      return res.status(400).json({ message: 'Invalid response ID.' });
    }
    const item = await LostFoundItem.findOne({ _id: req.params.id, posterId: student._id });
    if (!item) return res.status(404).json({ message: 'Your Lost & Found post was not found.' });
    if (item.status === 'Returned' || (status === 'Open' && item.status !== 'Closed') ||
        (status !== 'Open' && item.status !== 'Open')) {
      return res.status(409).json({ message: 'That status change is not allowed for this post.' });
    }

    if (responseId) {
      const matchingResponse = await LostFoundResponse.exists({
        _id: responseId,
        itemId: item._id,
        status: { $in: ['Pending', 'Contacted'] }
      });
      if (!matchingResponse) {
        return res.status(400).json({ message: 'Choose an active response for this post.' });
      }
    }

    const updatedItem = await LostFoundItem.findOneAndUpdate(
      { _id: item._id, posterId: student._id, status: item.status },
      {
        $set: {
          status,
          returnedAt: status === 'Returned' ? new Date() : null,
          returnResponseId: status === 'Returned' ? responseId || null : null,
          returnConfirmedById: status === 'Returned' ? student._id : null
        }
      },
      { new: true, runValidators: true }
    );
    if (!updatedItem) {
      return res.status(409).json({ message: 'The post changed. Refresh and try again.' });
    }
    res.json({ success: true, item: formatItem(updatedItem) });
  } catch (error) {
    console.error('Failed to update a Lost & Found post status:', error);
    res.status(500).json({ message: 'Failed to update the post status.' });
  }
});

export default router;
