import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  Thermometer,
} from 'lucide-react-native';

import { useTheme } from '@/hooks/use-theme';
import { describeWeather } from '@/lib/weather-format';

export function WeatherIcon({
  code,
  isDay,
  size = 20,
  color,
  strokeWidth = 1.9,
}: {
  code: number;
  isDay: boolean;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const theme = useTheme();
  const { label } = describeWeather(code, isDay);
  const props = {
    size,
    color: color ?? theme.text,
    strokeWidth,
    accessibilityLabel: label,
  };

  if (code === 0) return isDay ? <Sun {...props} /> : <Moon {...props} />;
  if (code === 1 || code === 2) return isDay ? <CloudSun {...props} /> : <CloudMoon {...props} />;
  if (code === 3) return <Cloud {...props} />;
  if (code === 45 || code === 48) return <CloudFog {...props} />;
  if (code >= 51 && code <= 57) return <CloudDrizzle {...props} />;
  if (code === 66 || code === 67) return <CloudSnow {...props} />;
  if (code >= 61 && code <= 65) return <CloudRain {...props} />;
  if (code >= 71 && code <= 77) return <CloudSnow {...props} />;
  if (code >= 80 && code <= 82) return <CloudRain {...props} />;
  if (code === 85 || code === 86) return <CloudSnow {...props} />;
  if (code >= 95) return <CloudLightning {...props} />;
  return <Thermometer {...props} />;
}
