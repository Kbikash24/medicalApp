import { Alert } from "react-native";

export function comingSoon(feature: string, hindi = false) {
  Alert.alert(
    feature,
    hindi
      ? "यह सुविधा जल्द आ रही है।"
      : "Coming soon. We're working on this feature.",
  );
}
