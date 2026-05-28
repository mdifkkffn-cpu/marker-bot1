require('dotenv').config();
const { 
  Client, 
  GatewayIntentBits, 
  SlashCommandBuilder, 
  PermissionFlagsBits, 
  REST, 
  Routes, 
  EmbedBuilder 
} = require("discord.js");
const fs = require("fs");
const express = require("express");
const axios = require("axios");

/* ==============================
   🌌 GLOBALNE VARIJABLE
============================== */
const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const LOG_CHANNEL_ID = "1476647523539226785";
const ROLE_ID = "1476339229230370836";
const SERVER_ID = "1260323486321217536";

// AI chat
const AI_CHANNEL_ID = process.env.AI_CHANNEL_ID;
const HUGGINGFACE_KEY = process.env.HUGGINGFACE_API_KEY;
const aiMemory = {}; // pamti posljednjih 20 poruka

const NEON_COLOR = "#8A2BE2";
const NEON_ACCENT = "#00E5FF";
const NEON_GIF = "https://i.imgur.com/3v5vOqi.gif";
const EPHEMERAL = 64;

/* ==============================
   🌍 EXPRESS SERVER
============================== */
const app = express();
app.get("/", (req, res) => res.send("🌌 Leda Markeri Bot radi 🔥"));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("🌍 Web server aktivan na portu", PORT));

/* ==============================
   🤖 DISCORD CLIENT
============================== */
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

/* ==============================
   🎨 EMBED HELPERS
============================== */
function neonEmbed(title, desc, emoji = "✨") {
  return new EmbedBuilder()
    .setColor(NEON_COLOR)
    .setAuthor({ name: "🌌 Leda Markeri — NEON System", iconURL: NEON_GIF })
    .setTitle(`${emoji} ${title}`)
    .setDescription(desc)
    .setThumbnail(NEON_GIF)
    .setFooter({ text: "🌙 Leda Markeri • Neon Edition", iconURL: NEON_GIF })
    .setTimestamp();
}

function progressEmbed(user, current, required) {
  return new EmbedBuilder()
    .setColor(NEON_ACCENT)
    .setAuthor({ name: "🔧 Napredak čišćenja — Leda NEON", iconURL: NEON_GIF })
    .setDescription(`🌐 **Korisnik:** ${user}\n⚡ **Progres:** \`${current}/${required}\``)
    .setThumbnail(NEON_GIF)
    .setFooter({ text: "Nastavi tako! 🔥", iconURL: NEON_GIF })
    .setTimestamp();
}

/* ==============================
   💾 DATA SYSTEM
============================== */
let userData = {};
if (fs.existsSync("data.json")) {
  try { userData = JSON.parse(fs.readFileSync("data.json")); } 
  catch { userData = {}; }
}
function saveData() { fs.writeFileSync("data.json", JSON.stringify(userData, null, 2)); }
function log(guild, message) { const channel = guild.channels.cache.get(LOG_CHANNEL_ID); if (channel) channel.send(message); }

/* ==============================
   📜 SLASH COMMANDS
============================== */
const commands = [
  new SlashCommandBuilder()
    .setName("markeri")
    .setDescription("Postavi marker korisniku")
    .addUserOption(opt => opt.setName("korisnik").setDescription("Izaberi korisnika").setRequired(true))
    .addIntegerOption(opt => opt.setName("kolicina").setDescription("Koliko markera treba da očisti").setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName("unmarkeri")
    .setDescription("Ukloni marker korisniku")
    .addUserOption(opt => opt.setName("korisnik").setDescription("Izaberi korisnika").setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName("ocisti")
    .setDescription("Dodaj očišćeni marker"),

  new SlashCommandBuilder()
    .setName("status")
    .setDescription("Provjeri status markera")
];

/* ==============================
   🚀 BOT READY
============================== */
client.once("clientReady", async () => {
  console.log("✅ BOT JE ONLINE");

  const rest = new REST({ version: "10" }).setToken(TOKEN);
  await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });

  console.log("⚡ Komande registrovane (NEON MODE).");
});

/* ==============================
   🎮 COMMAND HANDLER
============================== */
client.on("interactionCreate", async interaction => {

  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;
  const userId = interaction.user.id;
  const role = interaction.guild.roles.cache.get(ROLE_ID);

  if (!role) return interaction.reply({ embeds: [neonEmbed("Role greška", "Marker rola ne postoji!")], flags: EPHEMERAL });

  try {

    if (commandName === "markeri") {
      const korisnik = interaction.options.getUser("korisnik");
      const kolicina = interaction.options.getInteger("kolicina");
      const member = await interaction.guild.members.fetch(korisnik.id);
      await member.roles.add(role);
      userData[korisnik.id] = { current: 0, required: kolicina };
      saveData();
      await interaction.reply({ embeds: [neonEmbed("Marker postavljen", `${korisnik} mora očistiti **${kolicina}** markera.`, "📌")], flags: EPHEMERAL });
      log(interaction.guild, `📌 ${interaction.user.tag} postavio ${kolicina} markera za ${korisnik.tag}`);
    }

    if (commandName === "unmarkeri") {
      const korisnik = interaction.options.getUser("korisnik");
      const member = await interaction.guild.members.fetch(korisnik.id);
      if (!userData[korisnik.id]) return interaction.reply({ embeds: [neonEmbed("Greška", `${korisnik} nema aktivan marker.`, "❌")], flags: EPHEMERAL });
      await member.roles.remove(role);
      delete userData[korisnik.id];
      saveData();
      await interaction.reply({ embeds: [neonEmbed("Marker uklonjen", `Marker uklonjen za ${korisnik}.`, "🗑️")], flags: EPHEMERAL });
      log(interaction.guild, `🗑️ ${interaction.user.tag} uklonio marker za ${korisnik.tag}`);
    }

    if (commandName === "ocisti") {
      const entry = userData[userId];
      if (!entry) return interaction.reply({ embeds: [neonEmbed("Nemaš marker", "Nemaš aktivan marker.")], flags: EPHEMERAL });
      entry.current++;
      if (entry.current >= entry.required) {
        const member = await interaction.guild.members.fetch(userId);
        await member.roles.remove(role).catch(()=>{});
        delete userData[userId];
        saveData();
        return interaction.reply({ embeds: [neonEmbed("Svi markeri očišćeni!", `${interaction.user} završio sve!`, "🎉")] });
      }
      saveData();
      return interaction.reply({ embeds: [progressEmbed(interaction.user, entry.current, entry.required)], flags: EPHEMERAL });
    }

    if (commandName === "status") {
      const entry = userData[userId];
      if (!entry) return interaction.reply({ embeds: [neonEmbed("Nemaš marker", "Nemaš dodijeljen marker.", "❌")], flags: EPHEMERAL });
      return interaction.reply({ embeds: [neonEmbed("Tvoj status markera", `Progres: \`${entry.current}/${entry.required}\``, "📊")], flags: EPHEMERAL });
    }

  } catch (err) {
    console.error(err);
  }

});

/* ==============================
   🧠 AI CHAT SYSTEM (BESPLATNO)
============================== */
client.on("messageCreate", async message => {

  if (message.author.bot) return;
  if (message.channel.id !== AI_CHANNEL_ID) return;

  try {
    if (!aiMemory[message.channel.id]) aiMemory[message.channel.id] = [];

    aiMemory[message.channel.id].push({ role: "user", content: message.content });
    const context = aiMemory[message.channel.id].slice(-20).map(m => m.content).join("\n");

    const res = await axios.post(
      "https://api-inference.huggingface.co/models/EleutherAI/gpt-neo-2.7B",
      { inputs: context },
      { headers: { Authorization: `Bearer ${HUGGINGFACE_KEY}` } }
    );

    const reply = res.data[0]?.generated_text || "⚠ Nisam mogao odgovoriti.";

    aiMemory[message.channel.id].push({ role: "assistant", content: reply });

    await message.reply(reply);

  } catch (err) {
    console.error("AI ERROR:", err);
    message.reply("⚠ AI trenutno nije dostupan.");
  }

});

/* ==============================
   🔐 LOGIN
============================== */
client.login(TOKEN)
  .then(() => console.log("✅ LOGIN POSLAN"))
  .catch(err => console.error("❌ LOGIN ERROR:", err));
