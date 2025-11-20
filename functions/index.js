/* eslint-disable max-len */
const {setGlobalOptions} = require('firebase-functions/v2');
setGlobalOptions({
  region: 'us-central1',
  vpcConnector: 'fs-connector',
  vpcConnectorEgressSettings: 'ALL_TRAFFIC',
});
const express = require('express');
const cors = require('cors');
const {onRequest} = require('firebase-functions/v2/https');

const app = express();
app.use(cors({origin: true}));
app.use(express.json());

let tokenCache = {accessToken: null, expiresAt: 0};

function getCreds() {
  const id = process.env.FATSECRET_CLIENT_ID;
  const secret = process.env.FATSECRET_CLIENT_SECRET;
  if (!id || !secret) {
    throw new Error('Missing FATSECRET_CLIENT_ID or FATSECRET_CLIENT_SECRET env variables');
  }
  return {id, secret};
}

async function getAccessToken() {
  if (tokenCache.accessToken && Date.now() < tokenCache.expiresAt - 60000) {
    return tokenCache.accessToken;
  }
  const {id, secret} = getCreds();
  const basic = Buffer.from(`${id}:${secret}`).toString('base64');
  const res = await fetch('https://oauth.fatsecret.com/connect/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials&scope=basic',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token error: ${res.status} ${text}`);
  }
  const json = await res.json();
  tokenCache = {
    accessToken: json.access_token,
    expiresAt: Date.now() + ((json && typeof json.expires_in !== 'undefined' ? json.expires_in : 3600) * 1000),
  };
  return tokenCache.accessToken;
}

app.get('/fatsecret/search', async (req, res) => {
  try {
    const query = String(req.query.query || '').trim();
    const page = Number(req.query.page || 1);
    const max = Number(req.query.max || 20);
    if (!query || query.length < 2) {
      return res.status(400).json({error: 'Query too short'});
    }
    const token = await getAccessToken();
    const body = new URLSearchParams({
      method: 'foods.search',
      format: 'json',
      search_expression: query,
      page_number: String(page),
      max_results: String(max),
    });
    const fsRes = await fetch('https://platform.fatsecret.com/rest/server.api', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    const json = await fsRes.json();
    if (!fsRes.ok || (json && json.error)) {
      return res.status(400).json({error: (json && json.error) || `status ${fsRes.status}`});
    }
    const foods = json && json.foods ? json.foods : undefined;
    const items = foods && foods.food ? (Array.isArray(foods.food) ? foods.food : [foods.food]) : [];
    return res.json({foods: items});
  } catch (e) {
    return res.status(500).json({error: (e && e.message) ? e.message : 'Unknown error'});
  }
});

app.get('/fatsecret/details', async (req, res) => {
  try {
    const foodId = String(req.query.food_id || '').trim();
    if (!foodId) {
      return res.status(400).json({error: 'Missing food_id'});
    }
    const token = await getAccessToken();
    const body = new URLSearchParams({
      method: 'food.get.v2',
      format: 'json',
      food_id: foodId,
    });
    const fsRes = await fetch('https://platform.fatsecret.com/rest/server.api', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    const json = await fsRes.json();
    if (!fsRes.ok || (json && json.error)) {
      return res.status(400).json({error: (json && json.error) || `status ${fsRes.status}`});
    }
    return res.json(json);
  } catch (e) {
    return res.status(500).json({error: (e && e.message) ? e.message : 'Unknown error'});
  }
});

exports.api = onRequest(
  {
    region: 'us-central1',
    // Declare secrets for v2 so deploy/runtime can mount them
    secrets: ['FATSECRET_CLIENT_ID', 'FATSECRET_CLIENT_SECRET'],
    // If you later add a VPC connector for static egress, configure here:
    // vpcConnector: 'fs-connector',
    // vpcConnectorEgressSettings: 'ALL_TRAFFIC',
  },
  app,
);
