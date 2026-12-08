// Metro turns an image import into an asset source. Only PNG is imported today.
declare module "*.png" {
  import type { ImageSourcePropType } from "react-native";
  const source: ImageSourcePropType;
  export default source;
}
