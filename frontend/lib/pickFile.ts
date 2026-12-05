import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";

const MAX_PDF_BYTES = 15 * 1024 * 1024; // matches the backend limit

const imageOptions = {
  mediaTypes: ["images" as const],
  allowsEditing: true,
  quality: 0.8,
  base64: true,
};

export async function pickCameraBase64(): Promise<string | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (permission.status !== "granted") {
    Alert.alert("Permission required", "Please allow camera access to scan.");
    return null;
  }
  const result = await ImagePicker.launchCameraAsync(imageOptions);
  return result.canceled ? null : (result.assets[0].base64 ?? null);
}

export async function pickGalleryBase64(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync(imageOptions);
  return result.canceled ? null : (result.assets[0].base64 ?? null);
}

export async function pickPdfBase64(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "application/pdf",
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;

  const asset = result.assets[0];
  if (asset.size && asset.size > MAX_PDF_BYTES) {
    Alert.alert("File too large", "Please choose a PDF smaller than 15 MB.");
    return null;
  }
  return new File(asset.uri).base64();
}
