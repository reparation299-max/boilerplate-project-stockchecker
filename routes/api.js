'use strict';
const crypto = require('crypto');

const PROXY = 'https://stock-price-checker-proxy.freecodecamp.rocks/v1/stock';

// likes[SYMBOL] = Set d'IP anonymisées (hachées)
const likes = {};

function anonymize(ip) {
  return crypto.createHash('sha256').update(String(ip)).digest('hex');
}

async function getStock(symbol) {
  try {
    const response = await fetch(
      `${PROXY}/${encodeURIComponent(symbol)}/quote`
    );
    const data = await response.json();
    const price = data.latestPrice ?? data.close ?? data.price;
    if (typeof price !== 'number') {
      console.log('Réponse proxy inattendue pour', symbol, data);
      return null;
    }
    return { stock: data.symbol || symbol, price };
  } catch (e) {
    console.log('Erreur proxy pour', symbol, e.message);
    return null;
  }
}

module.exports = function (app) {
  app.route('/api/stock-prices').get(async function (req, res) {
    try {
      // Accepte stock=A&stock=B, mais aussi stock[]=A ou stock[0]=A
      let raw = req.query.stock;
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        raw = Object.values(raw);
      }
      const symbols = []
        .concat(raw || [])
        .map((s) => String(s).toUpperCase());
      const like = req.query.like === 'true' || req.query.like === true;

      if (symbols.length === 0 || symbols.length > 2) {
        return res.json({ error: 'provide one or two stock symbols' });
      }

      const results = [];
      for (const symbol of symbols) {
        const info = await getStock(symbol);
        if (!info) {
          return res.json({ error: `invalid symbol: ${symbol}` });
        }
        if (!likes[symbol]) likes[symbol] = new Set();
        if (like) likes[symbol].add(anonymize(req.ip));
        results.push({ ...info, likes: likes[symbol].size });
      }

      if (results.length === 1) {
        return res.json({ stockData: results[0] });
      }

      const [a, b] = results;
      const diff = a.likes - b.likes;
      return res.json({
        stockData: [
          { stock: a.stock, price: a.price, rel_likes: diff },
          { stock: b.stock, price: b.price, rel_likes: -diff }
        ]
      });
    } catch (err) {
      return res.status(500).json({ error: 'server error' });
    }
  });
};