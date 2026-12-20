const { getLeagueScope } = require('../league-scope');

module.exports = {
  commands: ['setpoints'],
  alias: 'setPoints',
  expectedArgs: '<week>',
  minArgs: 1,
  maxArgs: 1,

  permissionError: 'You need admin permissions to run this command.',
  permissions: ['ADMINISTRATOR'],

  callback: async (message, arguments, text, client, mongo) => {
    const week = Number(arguments[0]);

    if (Number.isNaN(week) || week < 1 || week > 18) {
      return message.reply('Sorry, that week is invalid.');
    }

    try {
      const { scheduleSchema, userSchema } = getLeagueScope().requireLeague(message.guild?.id);
      await mongo();

      const scheduleData = await scheduleSchema.findOne({
        week: String(week)
      });

      if (!scheduleData) {
        return message.reply(
          `I couldn't find the NFL schedule for Week ${week}.`
        );
      }

      if (!scheduleData.winners) {
        return message.reply(
          `The winners for Week ${week} have not been entered yet.`
        );
      }

      const winners = String(scheduleData.winners)
        .split(',')
        .map(team => team.trim())
        .filter(Boolean);

      const users = await userSchema.find();

      let scoredUsers = 0;
      let skippedUsers = 0;

      for (const user of users) {
        const picksArray = user.picks?.[week];

        if (!Array.isArray(picksArray) || picksArray.length === 0) {
          skippedUsers++;
          continue;
        }

        let score = 0;

        for (let gameIndex = 0; gameIndex < winners.length; gameIndex++) {

          // A tied NFL game awards no points to either team.
          if (winners[gameIndex].toUpperCase() === 'TIE') {
            continue;
          }

          if (picksArray[gameIndex] === winners[gameIndex]) {
            score += 1;
          }
        }

        await userSchema.updateOne(
          { id: user.id },
          {
            $set: {
              [`scores.${week}`]: score
            }
          }
        );

        scoredUsers++;
      }

      let response =
        `✅ Points have been calculated for Week ${week}. ` +
        `${scoredUsers} player${scoredUsers === 1 ? '' : 's'} scored.`;

      if (skippedUsers > 0) {
        response +=
          ` ${skippedUsers} player${skippedUsers === 1 ? '' : 's'} ` +
          `had no picks and were skipped.`;
      }

      return message.reply(response);

    } catch (error) {
      console.error('setPoints command error:', error);

      return message.reply(
        'There was an error calculating the weekly points.'
      );
    }
  }
};
