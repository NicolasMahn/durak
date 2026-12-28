import { BOT_LEVELS, type BotLevel } from '../../game/levels';
import { Choice } from './Choice';

const NAMES: Record<BotLevel, string> = { easy: 'Leicht', normal: 'Mittel', hard: 'Schwer' };

interface Props {
  level: BotLevel;
  onChange: (level: BotLevel) => void;
}

export function BotLevelChoice({ level, onChange }: Props) {
  return (
    <Choice
      label="Bots"
      isLabelled
      value={level}
      choices={BOT_LEVELS.map((value) => ({ value, text: NAMES[value] }))}
      onChange={onChange}
    />
  );
}
