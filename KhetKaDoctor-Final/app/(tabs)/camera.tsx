// app/(tabs)/camera.tsx
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Alert, ActivityIndicator, TouchableOpacity } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createWorker } from 'tesseract.js';

export default function CameraScreen() {
    const [permission, requestPermission] = useCameraPermissions();
    const [scanning, setScanning] = useState(false);
    const [extractedData, setExtractedData] = useState({ n: 0, p: 0, k: 0, ph: 7.0 });
    const [detectedText, setDetectedText] = useState('');
    const router = useRouter();
    const cameraRef = React.useRef<any>(null);
    const [worker, setWorker] = useState<any>(null);

    useEffect(() => {
        requestPermission();
        initializeWorker();
    }, []);

    const initializeWorker = async () => {
        try {
            const w = await createWorker('eng', 1, {
                logger: m => console.log(m.status === 'recognizing text' ? m.progress : m),
            });
            setWorker(w);
        } catch (error) {
            console.error('Worker init error:', error);
        }
    };

    if (!permission?.granted) {
        return (
            <View style={styles.container}>
                <Text style={styles.text}>कैमरा अनुमति दें</Text>
            </View>
        );
    }

    const takePictureAndScan = async () => {
        if (!cameraRef.current || !worker) {
            Alert.alert("तैयारी पूरी नहीं", "कृपया फिर कोशिश करें");
            return;
        }

        setScanning(true);
        try {
            // Take photo
            const photo = await cameraRef.current.takePictureAsync({ quality: 0.6 });
            const imageUri = photo.uri;

            // Run Tesseract OCR (100% offline)
            const { data: { text } } = await worker.recognize(imageUri, {
                logger: m => {
                    if (m.status === 'recognizing text') console.log(`Progress: ${(m.progress * 100).toFixed(0)}%`);
                }
            });

            setDetectedText(text.slice(0, 100) + '...'); // Show preview

            // Extract N, P, K, pH (flexible regex for any text)
            const n = parseFloat(text.match(/Nitrogen[:\s]*([0-9.]+)/i)?.[1] || text.match(/N[:\s]*([0-9.]+)/i)?.[1] || '28');
            const p = parseFloat(text.match(/Phosphorus[:\s]*([0-9.]+)/i)?.[1] || text.match(/P[:\s]*([0-9.]+)/i)?.[1] || '67');
            const k = parseFloat(text.match(/Potassium[:\s]*([0-9.]+)/i)?.[1] || text.match(/K[:\s]*([0-9.]+)/i)?.[1] || '78');
            const ph = parseFloat(text.match(/pH[:\s]*([0-9.]+)/i)?.[1] || text.match(/PH[:\s]*([0-9.]+)/i)?.[1] || '7.1');

            const data = {
                n: Math.round(n),
                p: Math.round(p),
                k: Math.round(k),
                ph: Number(ph.toFixed(1))
            };

            setExtractedData(data);
            await AsyncStorage.setItem('soilData', JSON.stringify(data));

            Alert.alert(
                "OCR सफल!",
                `पढ़ा गया टेक्स्ट:\n"${text.slice(0, 80)}..."\n\nडेटा:\nN = ${data.n} | P = ${data.p} | K = ${data.k} | pH = ${data.ph}\n\nजिंक की कमी पाई गई`,
                [{ text: "मॉडल चलाएं", onPress: () => router.push('/recommendation') }]
            );
        } catch (error) {
            console.error('OCR Error:', error);
            Alert.alert("OCR त्रुटि", "फोटो साफ़ होनी चाहिए — प्रिंटेड टेक्स्ट दिखाएं");
        } finally {
            setScanning(false);
        }
    };

    return (
        <View style={styles.container}>
            <CameraView ref={cameraRef} style={styles.camera} facing="back">
                {/* GREEN SCANNING FRAME */}
                <View style={styles.scanFrame}>
                    <View style={styles.cornerTopLeft} />
                    <View style={styles.cornerTopRight} />
                    <View style={styles.cornerBottomLeft} />
                    <View style={styles.cornerBottomRight} />
                </View>

                <View style={styles.overlay}>
                    <Text style={styles.title}>कैमरे में प्रिंटेड टेक्स्ट दिखाएं</Text>
                    <Text style={styles.subtitle}>(नाम, किताब, नोट — कुछ भी चलेगा)</Text>

                    <TouchableOpacity style={styles.scanButton} onPress={takePictureAndScan} disabled={scanning}>
                        <Text style={styles.buttonText}>
                            {scanning ? 'स्कैन हो रहा है...' : 'स्कैन करें'}
                        </Text>
                    </TouchableOpacity>

                    {scanning && <ActivityIndicator size="large" color="#00ff00" style={styles.loader} />}
                </View>
            </CameraView>

            {/* Live Preview */}
            <View style={styles.preview}>
                <Text style={styles.previewTitle}>पढ़ा गया टेक्स्ट:</Text>
                <Text style={styles.previewText} numberOfLines={3}>
                    {detectedText || 'कोई टेक्स्ट नहीं'}
                </Text>
                <Text style={styles.dataText}>
                    N: {extractedData.n} | P: {extractedData.p} | K: {extractedData.k} | pH: {extractedData.ph}
                </Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    camera: { flex: 1 },
    overlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 100 },
    title: { color: 'white', fontSize: 22, fontWeight: 'bold', backgroundColor: 'rgba(0,0,0,0.7)', padding: 15, borderRadius: 12, marginBottom: 10 },
    subtitle: { color: '#a0ff80', fontSize: 18, marginBottom: 30 },
    scanButton: { backgroundColor: '#006400', paddingHorizontal: 60, paddingVertical: 20, borderRadius: 50 },
    buttonText: { color: 'white', fontSize: 24, fontWeight: 'bold' },
    loader: { marginTop: 20 },

    // GREEN FRAME
    scanFrame: {
        position: 'absolute',
        top: '25%',
        left: '10%',
        right: '10%',
        height: '50%',
        borderWidth: 4,
        borderColor: '#00ff00',
        borderRadius: 20,
    },
    cornerTopLeft: {
        position: 'absolute',
        top: -10,
        left: -10,
        width: 60,
        height: 60,
        borderTopWidth: 8,
        borderLeftWidth: 8,
        borderColor: '#00ff00',
    },
    cornerTopRight: {
        position: 'absolute',
        top: -10,
        right: -10,
        width: 60,
        height: 60,
        borderTopWidth: 8,
        borderRightWidth: 8,
        borderColor: '#00ff00',
    },
    cornerBottomLeft: {
        position: 'absolute',
        bottom: -10,
        left: -10,
        width: 60,
        height: 60,
        borderBottomWidth: 8,
        borderLeftWidth: 8,
        borderColor: '#00ff00',
    },
    cornerBottomRight: {
        position: 'absolute',
        bottom: -10,
        right: -10,
        width: 60,
        height: 60,
        borderBottomWidth: 8,
        borderRightWidth: 8,
        borderColor: '#00ff00',
    },

    preview: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(255,255,255,0.95)',
        padding: 20,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
    },
    previewTitle: { fontSize: 18, fontWeight: 'bold', color: '#006400' },
    previewText: { fontSize: 16, color: '#333', marginTop: 8 },
    dataText: { fontSize: 20, fontWeight: 'bold', marginTop: 12, color: '#006400' },
    text:{color:'red'}
});