import { Telegraf, Markup } from "telegraf";
import {
  Connection,
  PublicKey,
  LAMPORTS_PER_SOL,
  clusterApiUrl,
  Keypair,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import { message } from "telegraf/filters";

const bot = new Telegraf("8308744163:AAE05zUpXcEWiRFEwQV4mVKZaJasb7d5-Xs");
const connection = new Connection(clusterApiUrl("devnet"));

interface PendingRequestType {
  type: "SEND_SOL" | "SEND_TOKEN";
  amount?: number;
  to?: string;
}

const USERS: Record<string, Keypair> = {};
const PENDING_REQUESTS: Record<string, PendingRequestType> = {};

const keyboard = Markup.inlineKeyboard([
  [
    Markup.button.callback("🔑 Generate Wallet", "generate_wallet"),
    Markup.button.callback("Show public key", "show_public_key"),
    Markup.button.callback("Airdrop 2 sol", "airdrop_sol"),
    Markup.button.callback("Check your balance", "balance_check"),
  ],
]);

const postWalletCreationKeyboard = Markup.inlineKeyboard([
  [
    Markup.button.callback("Send SOL", "send_sol"),
    Markup.button.callback("Show public key", "show_public_key"),
  ],
]);

bot.start(async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  let welcomeMessage = `Hi there`;

  return ctx.reply(welcomeMessage, {
    parse_mode: "MarkdownV2",
    ...keyboard,
  });
});

bot.action("generate_wallet", (ctx) => {
  ctx.answerCbQuery("Generating new wallet...");
  const keypair = Keypair.generate();
  const userId = ctx.from?.id;
  USERS[userId] = keypair;

  ctx.sendMessage(
    `New wallet created for you with public key ${keypair.publicKey.toBase58()}`,
    {
      parse_mode: "Markdown",
      ...postWalletCreationKeyboard,
    }
  );
});

bot.action("show_public_key", (ctx) => {
  const userId = ctx.from.id;
  const keypair = USERS[userId];
  ctx.sendMessage(`your public key is this: ${keypair?.publicKey.toBase58()}`, {
    parse_mode: "Markdown",
    ...postWalletCreationKeyboard,
  });
});

bot.action("send_sol", (ctx) => {
  const userId = ctx.from?.id;
  ctx.answerCbQuery();
  ctx.sendMessage("Can u share the address to send to");
  PENDING_REQUESTS[userId] = {
    type: "SEND_SOL",
  };
});

bot.action("balance_check", async (ctx) => {
  const userId = ctx.from.id;
  const keypair = USERS[userId];
  const PublicKey = keypair?.publicKey;
  ctx.answerCbQuery("checking rpc for balance");
  try {
    const lamports = await connection.getBalance(PublicKey!);
    const solBalance = lamports / LAMPORTS_PER_SOL;
    ctx.sendMessage(`your balance is : ${solBalance}`);
  } catch (error) {
    ctx.sendMessage("error checking balance");
  }
});

bot.action("airdrop_sol", async (ctx) => {
  const userId = ctx.from.id;
  const keypair = USERS[userId];
  const PublicKey = keypair?.publicKey;
  const amountToAirdrop = 2 * LAMPORTS_PER_SOL;
  ctx.answerCbQuery("trying sending Sol");
  try {
    const sig = await connection.requestAirdrop(PublicKey!, amountToAirdrop);
    ctx.sendMessage(`transaction complete with signature: ${sig}`);
  } catch (error) {
    ctx.sendMessage("error requesting airdrop");
    console.log(error);
  }
});

bot.on(message("text"), async (ctx) => {
  const userId = ctx.from?.id;
  if (PENDING_REQUESTS[userId]?.type == "SEND_SOL") {
    const reciversPubKey = ctx.message.text;
    PENDING_REQUESTS[userId].to = reciversPubKey.toString();
    ctx.sendMessage("How much SOL do you want to send");
    // const amountToSend = parseInt(ctx.message.text);
    const amountToSend = 1
    ctx.sendMessage(
      `Initiated a txn for ${amountToSend} SOL to ${PENDING_REQUESTS[userId]?.to}`
    );
    try {
      const reciversPubKey = PENDING_REQUESTS[userId]?.to;
      const publicKeyObject = new PublicKey(reciversPubKey!);
      const reciversPubKeyInPubkeyType = publicKeyObject;
      const keypair = USERS[userId];
      const transferInstruction = SystemProgram.transfer({
        fromPubkey: keypair?.publicKey!,
        toPubkey: reciversPubKeyInPubkeyType,
        lamports: amountToSend * LAMPORTS_PER_SOL,
      });
      const transaction = new Transaction().add(transferInstruction);
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = keypair?.publicKey;

      transaction.sign(keypair!);
      const signature = await connection.sendRawTransaction(
        transaction.serialize()
      );
      ctx.sendMessage(
        `done sending sol and the transaction signature is this: ${signature}`
      );
    } catch (error) {
      ctx.sendMessage("failed sending sol");
    }
  } else {
    delete PENDING_REQUESTS[userId];
  }
});

await bot.launch().then(() => console.log("bot started"));
