const { getLeagueScope } = require('../league-scope');


module.exports = {
  commands: ['allpicks'],
  alias: 'allpicks',
  expectedArgs: '<week>',
  minArgs: 1,
  maxArgs: 1,

  permissionError: 'You need administrator permissions to run this command.',
  permissions: ['ADMINISTRATOR'],

  callback: async (message, arguments, text, client, mongo, Discord) => {
    const week = Number(arguments[0]);

    if (!message.guild) {
      return message.reply(
        'This command must be used inside a Discord server.'
      );
    }

    if (!message.member?.permissions.has(8n)) {
      return message.reply(
        'Only administrators can view everyone’s picks.'
      );
    }

    if (!Number.isInteger(week) || week < 1 || week > 18) {
      return message.reply(
        'Please enter a valid NFL week from 1 to 18.'
      );
    }

    try {
      const { scheduleSchema, userSchema } = getLeagueScope().requireLeague(message.guild?.id);
      await mongo();

      const schedule = await scheduleSchema.findOne({
        week: String(week)
      });

      if (!schedule) {
        return message.reply(
          `No schedule was found for Week ${week}.`
        );
      }

      const guildMembers = await message.guild.members.fetch();
      const users = await userSchema.find();

      const participants = users
        .filter(user => {
          const picks = user.picks?.[week];

          return (
            guildMembers.has(String(user.id)) &&
            Array.isArray(picks) &&
            picks.some(pick => Boolean(pick))
          );
        })
        .map(user => {
          const member = guildMembers.get(String(user.id));

          return {
            name: member.displayName || user.name || 'Unknown User',
            picks: user.picks[week]
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));

      if (participants.length === 0) {
        return message.reply(
          `Nobody has submitted picks for Week ${week} yet.`
        );
      }

      const totalGames = Math.floor(schedule.games.length / 2);
      const playersPerPage = 10;
      const totalPages = Math.ceil(
        participants.length / playersPerPage
      );

      for (let page = 0; page < totalPages; page++) {
        const start = page * playersPerPage;

        const pagePlayers = participants.slice(
          start,
          start + playersPerPage
        );

        const embed = new Discord.EmbedBuilder()
          .setTitle(`🏈 1st & 10 NFL Pick’em — Week ${week}`)
          .setColor(0x3498db)
          .setDescription(
            `Total participants: ${participants.length}\n` +
            `Total games: ${totalGames}`
          )
          .setFooter({
            text: `Page ${page + 1} of ${totalPages}`
          });

        pagePlayers.forEach((player, index) => {
          const selections = [];

          for (let game = 0; game < totalGames; game++) {
            const pick = player.picks[game];

            selections.push(
              `${game + 1}. ${pick ? String(pick).toUpperCase() : 'No pick'}`
            );
          }

          const completed = player.picks
            .slice(0, totalGames)
            .filter(Boolean).length;

          embed.addFields({
            name: `${start + index + 1}. ${player.name} (${completed}/${totalGames})`,
            value: selections.join(' | '),
            inline: false
          });
        });

        await message.author.send({
          embeds: [embed]
        });
      }

      return message.reply(
        `✅ Week ${week} picks for ${participants.length} players have been sent to your DMs.`
      );

    } catch (error) {
      console.error('allpicks command error:', error);

      return message.reply(
        'There was an error loading or sending everyone’s picks. Please make sure your DMs are enabled.'
      );
    }
  }
};
