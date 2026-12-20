'use strict';

const mongoose = require('mongoose');
const baseUsers = require('./schemas/user-schema');
const baseSchedule = require('./schemas/schedule-schema');

const snowflake = /^[1-9][0-9]{16,19}$/;

function readLeagueConfig(env = process.env) {
  const madden = (env.PICKEM_MADDEN_GUILD_ID || '').trim();
  const second = (env.PICKEM_SECOND_GUILD_ID || '').trim();

  if (!snowflake.test(madden)) {
    throw new Error('Set PICKEM_MADDEN_GUILD_ID to the existing Madden Discord server ID before starting.');
  }
  if (second && (!snowflake.test(second) || second === madden)) {
    throw new Error('PICKEM_SECOND_GUILD_ID must be a different valid Discord server ID.');
  }
  return { madden, second: second || null };
}

function createLeagueScope({ madden, second }, models) {
  const { primaryUsers, primarySchedule, modelFor } = models;
  const primary = Object.freeze({
    userSchema: primaryUsers,
    scheduleSchema: primarySchedule
  });
  const secondary = second ? Object.freeze({
    userSchema: modelFor(`PickemUsers_${second}`, primaryUsers.schema, `pickem_users_${second}`),
    scheduleSchema: modelFor(`PickemSchedule_${second}`, primarySchedule.schema, `pickem_schedule_${second}`)
  }) : null;

  function modelsForGuild(guildId) {
    if (guildId === madden) return primary;
    if (secondary && guildId === second) return secondary;
    return null;
  }

  function requireLeague(guildId) {
    const league = modelsForGuild(guildId);
    if (!league) throw new Error('Pick’em is not configured for this Discord server.');
    return league;
  }

  function sessionKeyFor(guildId, userId, week) {
    requireLeague(guildId);
    return `${guildId}:${userId}:${week}`;
  }

  return {
    modelsForGuild,
    requireLeague,
    sessionKeyFor,
    leagues: [primary, ...(secondary ? [secondary] : [])]
  };
}

let scope;

function getLeagueScope() {
  if (!scope) {
    scope = createLeagueScope(readLeagueConfig(), {
      primaryUsers: baseUsers,
      primarySchedule: baseSchedule,
      modelFor: (name, schema, collection) =>
        mongoose.models[name] || mongoose.model(name, schema.clone(), collection)
    });
  }
  return scope;
}

module.exports = { readLeagueConfig, createLeagueScope, getLeagueScope };
