import { ImageSourcePropType } from "react-native";
import { LocalNewsItem } from "@routine/shared";

const EDITORIAL_IMAGES: Record<LocalNewsItem["imageKey"], ImageSourcePropType> = {
  civic: require("../../assets/news/civic.jpg"),
  weather: require("../../assets/news/weather.jpg"),
  community: require("../../assets/news/community.jpg"),
};

export function getNewsEditorialImage(
  imageKey: LocalNewsItem["imageKey"],
  customUri?: string | null,
): ImageSourcePropType {
  if (customUri && customUri.trim().length > 0) {
    return { uri: customUri.trim() };
  }
  return EDITORIAL_IMAGES[imageKey];
}
