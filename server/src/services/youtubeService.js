const axios = require('axios');

const searchVideo = async (query) => {
  try {
    const res = await axios.get('https://www.googleapis.com/youtube/v3/search', {
      params: {
        key: process.env.YOUTUBE_API_KEY,
        q: `${query} explained for students`,
        part: 'snippet',
        type: 'video',
        maxResults: 1,
        safeSearch: 'strict',
        videoEmbeddable: 'true',
      },
    });

    const item = res.data.items?.[0];
    if (!item) return null;

    return {
      videoId: item.id.videoId,
      title: item.snippet.title,
      channel: item.snippet.channelTitle,
      thumbnail: item.snippet.thumbnails?.medium?.url,
    };
  } catch (err) {
    console.error('YouTube search error:', err.response?.data?.error?.message || err.message);
    return null;
  }
};

module.exports = { searchVideo };