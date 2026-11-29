const { requireSignedInUser, isApprovedUser, sendError, HttpError, handleCors } = require('./_lib/auth');
const { getLiveInputOverview } = require('./_lib/cloudflare');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (handleCors(req, res)) return;

  try {
    if (req.method !== 'GET') throw new HttpError(405, 'Method not allowed.');
    // Live / offline is public; the replay list is for approved members only
    let canSeeReplays = false;
    if (req.headers.authorization) {
      const { uid } = await requireSignedInUser(req);
      canSeeReplays = await isApprovedUser(uid);
    }

    const { live, ingest, replays } = await getLiveInputOverview();
    return res.status(200).json({ live, ingest, replays: canSeeReplays ? replays : [] });
  } catch (error) {
    return sendError(res, error);
  }
};