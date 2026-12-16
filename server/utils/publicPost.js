const mongoose = require('mongoose');
const Post = require('../models/Post');
const Board = require('../models/Board');

/**
 * A post that anyone signed in can open — the only kind an admin may point a broadcast push
 * or a home banner at. Hidden / report-hidden posts, group posts and school-board posts fail.
 * Returns { post } or { error } (a Korean message for the admin console).
 */
async function findPublicPost(postId) {
  if (!mongoose.isValidObjectId(String(postId))) return { error: '연결할 글 ID가 올바르지 않아요.' };
  const post = await Post.findById(postId).select('title hidden autoHidden groupId boardId').lean();
  if (!post) return { error: '연결할 글을 찾을 수 없어요.' };
  const board = post.boardId ? await Board.findById(post.boardId).select('isUniversityBoard').lean() : null;
  if (post.hidden || post.autoHidden || post.groupId || board?.isUniversityBoard) {
    return { error: '모두가 볼 수 있는 글만 연결할 수 있어요 (숨김·모임·학교 게시판 글 제외).' };
  }
  return { post };
}

module.exports = { findPublicPost };
