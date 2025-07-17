import * as commander from 'commander';
import { addExitCommand } from './exit';
import { exit, isExit } from '../exit';
import { readArgs, writeLine } from '../io';
import { addListGroupsCommand } from './listGroups';
import { addCreateGroupCommand } from './createGroup';
import { addSendMessageCommand } from './sendMessage';
import { addAddGroupMembersCommand } from './addGroupMembers';
import { addDeleteGroupMembersCommand } from './deleteGroupMembers';
import { XmtpService } from '../../utils/xmtp';
import { addMyIdentifierCommand } from './myIdentifier';
import { messageBusInstance } from '../../utils/messageBus';
import { DecodedMessage, ExtractCodecContentTypes } from '@xmtp/node-sdk';


export const addStartCommand = (program: commander.Command) => {
  program
    .command('start')
    .argument('privateKey')
    .action(async (privateKey) => {
      writeLine('Initializing...');

      await XmtpService.initPersistentClient(privateKey);
      const client = XmtpService.getPersistentClient();

      if (!client) {
        writeLine('Unable to login');

        return;
      }

      const messageHandler = (message: DecodedMessage<ExtractCodecContentTypes>) => {
        messageBusInstance.handleMessage(message);
      };

      const newMessagesListenerThread = XmtpService.assignEventsHandler(client, messageHandler);
      await XmtpService.syncHistory(client, messageHandler);

      const subProgram = new commander.Command();
      subProgram.exitOverride();

      addMyIdentifierCommand(subProgram);
      addExitCommand(subProgram);
      addListGroupsCommand(subProgram);
      addCreateGroupCommand(subProgram);
      addSendMessageCommand(subProgram);
      addAddGroupMembersCommand(subProgram);
      addDeleteGroupMembersCommand(subProgram);

      while (!isExit()) {
        let readArgv: Array<string> = [];
        try {
          readArgv = await readArgs('Come on (-h --help): ');
        } catch (e) {
          exit();

          continue;
        }

        const argv = [
          process.argv[0],
          process.argv[1],
          ...readArgv,
        ];

        try {
          await subProgram.parseAsync(argv);
        } catch (e) {
          // do nothing
        }
      }
    })
  ;
}
