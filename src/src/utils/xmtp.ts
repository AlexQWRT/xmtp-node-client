import {
  AsyncStream,
  Client,
  DecodedMessage,
  ExtractCodecContentTypes,
  Identifier,
  IdentifierKind,
  ListMessagesOptions,
  Signer,
  XmtpEnv
} from '@xmtp/node-sdk';
import { ethers } from 'ethers';
import {GroupMessageKind, SortDirection} from '@xmtp/node-bindings';
import {GroupUpdated} from "@xmtp/proto/ts/dist/types/mls/message_contents/transcript_messages.pb";

export type MessageHandler = (message: DecodedMessage<ExtractCodecContentTypes>) => void | Promise<void>;


export class XmtpService {
  private static client: Client | null = null;

  private static RETRY_DELAY_MS = 5000; // 5s
  private static HEARTBEAT_CHECK_INTERVAL_MS = 10000; // 10s
  private static HEARTBEAT_STALE_MS = 60000; // 60s

  public static getPersistentClient = (): Client | null => {
    return this.client;
  };

  public static initPersistentClient = async (privateKey: string): Promise<Client | null> => {
    const createdClient = await this.createClient(privateKey);

    return (this.client = createdClient);
  }

  public static createClient = async (privateKey: string): Promise<Client | null> => {
    const wallet = new ethers.Wallet(privateKey);
    const signer: Signer = {
      type: 'EOA',
      getIdentifier: () => this.getIdentifier(wallet.address),
      signMessage: async (message: string): Promise<Uint8Array> => {
        const result = await wallet.signMessage(message);

        return Buffer.from(result.slice(2), 'hex');
      },
    };
    const options = {
      env: this.getEnv(),
      apiUrl: this.getApiUrl(),
      // loggingLevel: LogLevel.trace,
      structuredLogging: true,
      disableAutoRegister: false,
      dbPath: this.getDbName(wallet.address),
      dbEncryptionKey: Buffer.from(privateKey, 'hex'),
    };

    return Client.create(signer, options)
      .then(async (client) => {
        // revoke all other installations
        const inboxId = client.inboxId;
        const inboxStates = await Client.inboxStateFromInboxIds([inboxId], this.getEnv());

        if (1 < inboxStates[0].installations.length) {
          console.log('Other installations detected. Revoking...');
          await client.revokeAllOtherInstallations();
        }

        return client;
      })
      .catch(async (e) => {
        console.error(e);

        const inboxId = this.extractInboxIdFromError(e);

        if (!inboxId) {
          return null;
        }

        // now we can deal with case of installations overflow
        const inboxStates = await Client.inboxStateFromInboxIds([inboxId], this.getEnv());

        const toRevokeInstallationBytes = inboxStates[0].installations.map((i) => i.bytes);

        await Client.revokeInstallations(
          signer,
          inboxId,
          toRevokeInstallationBytes,
          this.getEnv(),
        );

        return Client.create(signer, options);
      })
      .catch((e) => {
        console.error(e);

        return null;
      })
  };

  public static publicAddressesToInboxesIds = async (
    client: Client,
    publicAddresses: Array<string>,
  ): Promise<Array<string>> => {
    const normalizedPublicAddresses = this.normalizePublicAddresses(publicAddresses);

    const identifiers = this.publicAddressesToIdentifiers(normalizedPublicAddresses);
    const canMessage = await client.canMessage(identifiers);

    let result = false;
    if (canMessage.size) {
      result = true;

      for (const publicAddress of normalizedPublicAddresses) {
        result &&= (canMessage.get(publicAddress) || false);
      }
    }
    if (!result) {
      throw new Error('You are not allowed to message to all these users');
    }

    const inboxesPromises: Array<Promise<string | null>> = [];
    identifiers.map((id) => {
      inboxesPromises.push(client.getInboxIdByIdentifier(id));
    });
    const inboxes = await Promise.all(inboxesPromises);

    if (inboxes.length !== inboxesPromises.length) {
      throw new Error('Not all provided addresses have been registered in blockchain messenger');
    }

    const inboxesIds: Array<string> = [];

    inboxes.forEach((inboxId: string | null) => {
      if (!!inboxId) {
        inboxesIds.push(inboxId);
      }
    });

    return inboxesIds;
  }

  public static assignEventsHandler = (client: Client, callback: MessageHandler): Promise<void> => {
    return new Promise(async () => {
      while (true) {
        let stream: AsyncStream<DecodedMessage<string | GroupUpdated>>;
        let heartbeatTimer: NodeJS.Timeout | undefined;

        try {
          stream = await client.conversations.streamAllGroupMessages();

          let lastMessageTime = Date.now();

          heartbeatTimer = setInterval(() => {
            if (Date.now() - lastMessageTime > this.HEARTBEAT_STALE_MS) {
              if (stream) {
                stream.return();
              }
            }
          }, this.HEARTBEAT_CHECK_INTERVAL_MS);

          for await (const message of stream) {
            lastMessageTime = Date.now();
            if (
              undefined === message ||
              'application' !== message.kind ||
              client.inboxId === message.senderInboxId
            ) {
              continue;
            }
            await callback(message);
          }
        } catch (error) {
          console.error('Stream error:', error);
          console.log(`Waiting ${this.RETRY_DELAY_MS / 1000}s before retrying.`);
          await this.sleep(this.RETRY_DELAY_MS);
        } finally {
          if (heartbeatTimer) {
            clearInterval(heartbeatTimer);
          }
        }
      }
    });
  }


  public static syncHistory = async (client: Client, callback: MessageHandler): Promise<void> => {
    const groupsLastMessages: Map<string, DecodedMessage<ExtractCodecContentTypes> | undefined> = new Map();

    let groups = client.conversations.listGroups();

    for (const group of groups) {
      const message = (await group.messages({
        direction: SortDirection.Descending,
        limit: 1,
        kind: GroupMessageKind.Application,
      }))[0] || undefined;

      groupsLastMessages.set(group.id, message);
    }

    await client.conversations.syncAll();
    groups = client.conversations.listGroups();

    for (const group of groups) {
      const listOptions: ListMessagesOptions = {
        limit: 2,
        kind: GroupMessageKind.Application,
      };
      let lastGroupMessage = groupsLastMessages.get(group.id);

      if (undefined !== lastGroupMessage) {
        listOptions.sentAfterNs = lastGroupMessage.sentAtNs;
      }

      let newMessages: Array<DecodedMessage<ExtractCodecContentTypes>>;

      do {
        newMessages = (await group.messages(listOptions))
          .filter((message) => message.id !== lastGroupMessage?.id)
        ;

        for (const newMessage of newMessages) {
          if ('membership_change' === newMessage.kind) {
            continue;
          }
          await callback(newMessage);
        }

        if (0 !== newMessages.length) {
          lastGroupMessage = newMessages[newMessages.length - 1];
          listOptions.sentAfterNs = lastGroupMessage.sentAtNs;
        }
      } while (0 !== newMessages.length);
    }
  }

  private static sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  private static extractInboxIdFromError = (e: any): string | null => {
    return /(?<=InboxID )[0-9a-f]{64}/.exec(e.toString())?.at(0) || null;
  }

  private static getEnv = (): XmtpEnv => {
    return (process.env.XMTP_ENV as XmtpEnv) || 'dev';
  }

  private static getApiUrl = (): string|undefined => {
    return process.env.XMTP_API_URL || undefined;
  };

  private static getDbName = (publicAddress: string): string => {
    const apiUrl = this.getApiUrl();

    return ''
      .concat('/app/resources/private/xmtp-dbs/')
      .concat(publicAddress)
      .concat('-')
      .concat(this.getEnv())
      .concat(undefined === apiUrl ? '' : `-${apiUrl.replace(/[\\/:"*?<>|]/g, '')}`)
      .concat('.db3')
    ;
  }

  private static getIdentifier = (publicAddress: string): Identifier => ({
    identifier: publicAddress,
    identifierKind: IdentifierKind.Ethereum,
  })

  private static publicAddressesToIdentifiers = (publicAddresses: Array<string>): Array<Identifier> => {
    return publicAddresses.map(this.getIdentifier);
  }

  private static normalizePublicAddresses = (publicAddresses: Array<string>): Array<string> => {
    return publicAddresses.map((publicAddress) => publicAddress.toLowerCase());
  }
}
