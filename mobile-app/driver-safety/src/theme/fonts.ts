import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
} from '@expo-google-fonts/instrument-sans';
import { Outfit_600SemiBold, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { useFonts } from 'expo-font';
import { Text, TextInput } from 'react-native';
import { Fonts } from './tokens';

const APP_FONTS = {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
  Outfit_600SemiBold,
  Outfit_700Bold,
};

export function useAppFonts(): boolean {
  const [loaded] = useFonts(APP_FONTS);
  return Boolean(loaded);
}

let defaultsApplied = false;

export function applyDefaultUiFonts(): void {
  if (defaultsApplied) return;
  defaultsApplied = true;

  const body = { fontFamily: Fonts.body };

  const TextAny = Text as unknown as {
    defaultProps?: { style?: unknown };
  };
  TextAny.defaultProps = TextAny.defaultProps ?? {};
  TextAny.defaultProps.style = [TextAny.defaultProps.style, body];

  const InputAny = TextInput as unknown as {
    defaultProps?: { style?: unknown };
  };
  InputAny.defaultProps = InputAny.defaultProps ?? {};
  InputAny.defaultProps.style = [InputAny.defaultProps.style, body];
}
