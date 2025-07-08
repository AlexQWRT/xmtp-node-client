import * as commander from 'commander';
import { getPersistentClient, initPersistentClient } from '../../utils/xmtp';
import { addExitCommand } from './exit';
import { exit, isExit } from '../exit';
import { readArgs, writeLine } from '../io';
import { addListGroupsCommand } from './listGroups';
import { addCreateGroupCommand } from './createGroup';
import { addSendMessageCommand } from './sendMessage';
import { addAddGroupMembersCommand } from './addGroupMembers';
import { addDeleteGroupMembersCommand } from './deleteGroupMembers';


export const addStartCommand = (program: commander.Command) => {
  program
    .command('start')
    .argument('privateKey')
    .action(async (privateKey) => {
      writeLine('Initializing...');

      await initPersistentClient(privateKey);
      const client = getPersistentClient();

      if (!client) {
        writeLine('Unable to login');

        return;
      }

      const messagesListener = new Promise(async () => {
        const stream = await client.conversations.streamAllGroupMessages();

        try {
          for await (const message of stream) {
            console.log("New message:", message);
          }
        } catch (error) {
          console.error(error);
        }
      });

      const subProgram = new commander.Command();
      subProgram.exitOverride();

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
