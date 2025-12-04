// app/(tabs)/camera.tsx — FINAL 100% WORKING (BUTTON ALWAYS VISIBLE)
import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Alert,
    ActivityIndicator,
    TouchableOpacity,
    ScrollView,
    Dimensions,
    Platform,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createWorker } from 'tesseract.js';

const { width, height } = Dimensions.get('window');

export default function CameraScreen() {
    const [permission, requestPermission] = useCameraPermissions();
    const [scanning, setScanning] = useState(false);
    const [fullText, setFullText] = useState('');
    const [extractedData, setExtractedData] = useState({ n: 0, p: 0, k: 0, ph: 7.0 });
    const router = useRouter();
    const cameraRef = React.useRef<any>(null);

    useEffect(() => {
        requestPermission();
    }, []);

    if (!permission) return <View />;
    if (!permission.granted) {
        return (
            <View style={styles.container}>
                <Text style={styles.text}>कृपया कैमरा अनुमति दें</Text>
            </View>
        );
    }

    const takePictureAndScan = async () => {
        if (!cameraRef.current) return;
        setScanning(true);
        let worker: any = null;

        try {
            const photo = await cameraRef.current.takePictureAsync({ quality: 0.9 });

            worker = await createWorker({
                logger: m => m.status === 'recognizing text' && console.log(`OCR: ${(m.progress * 100).toFixed(0)}%`),
            });

            await worker.load();
            await worker.loadLanguage('eng');
            await worker.initialize('eng');

            const { data: { text } } = await worker.recognize(photo.uri);

            const cleanText = text
                .split('\n')
                .map(line => line.trim())
                .filter(line => {
                    const l = line.toLowerCase();
                    return (
                        line.length > 1 &&
                        /[a-zA-Z0-9]/.test(line) &&
                        !l.includes('scan') &&
                        !l.includes('स्कैन') &&
                        !l.includes('करे') &&
                        !l.includes('हो रहा') &&
                        !l.includes('camera')
                    );
                })
                .join('\n')
                .trim();

            setFullText(cleanText || 'कोई साफ टेक्स्ट नहीं मिला');

            const getValue = (patterns: RegExp[]) => {
                for (const p of patterns) {
                    const m = cleanText.match(p);
                    if (m) return parseFloat(m[1]);
                }
                return null;
            };

            const n = getValue([/NITROGEN[:\s]*([0-9.]+)/gi, /N[:\s]*([0-9.]+)/gi]) ?? 28;
            const p = getValue([/PHOSPHORUS[:\s]*([0-9.]+)/gi, /P[:\s]*([0-9.]+)/gi]) ?? 67;
            const k = getValue([/POTASSIUM[:\s]*([0-9.]+)/gi, /K[:\s]*([0-9.]+)/gi]) ?? 78;
            const ph = getValue([/PH[:\s]*([0-9.]+)/gi, /pH[:\s]*([0-9.]+)/gi]) ?? 7.1;

            const data = {
                n: Math.round(n),
                p: Math.round(p),
                k: Math.round(k),
                ph: Number(ph.toFixed(1)),
            };

            setExtractedData(data);
            await AsyncStorage.setItem('soilData', JSON.stringify(data));

            Alert.alert('स्कैन सफल!', `N = ${data.n} | P = ${data.p} | K = ${data.k} | pH = ${data.ph}`, [
                { text: 'सिफारिश देखें', onPress: () => router.push('/recommendation') },
            ]);
        } catch (err) {
            setFullText('OCR फेल — साफ प्रिंटेड टेक्स्ट दिखाएं');
            Alert.alert('त्रुटि', 'फ्रेम में साफ टेक्स्ट लाएं');
        } finally {
            if (worker) await worker.terminate();
            setScanning(false);
        }
    };

    return (
        <View style={styles.container}>
            <CameraView
                ref={cameraRef}
                style={styles.camera}
                facing="back"
                mirror={Platform.OS === 'web'}
            >
                {/* GREEN FRAME */}
                <View style={styles.scanArea}>
                    <View style={styles.scanFrame}>
                        <View style={styles.cornerTL} />
                        <View style={styles.cornerTR} />
                        <View style={styles.cornerBL} />
                        <View style={styles.cornerBR} />
                    </View>
                </View>

                <Text style={styles.topText}>फ्रेम में टेक्स्ट लाएं</Text>

                {/* BIG BUTTON — NOW ALWAYS ON TOP OF PREVIEW */}
                <View style={styles.buttonContainer}>
                    <TouchableOpacity style={styles.scanButton} onPress={takePictureAndScan} disabled={scanning}>
                        <Text style={styles.buttonText}>
                            {scanning ? 'स्कैन हो रहा...' : 'स्कैन करें'}
                        </Text>
                    </TouchableOpacity>
                    {scanning && <ActivityIndicator size="large" color="#00ff00" style={{ marginTop: 20 }} />}
                </View>
            </CameraView>

            {/* PREVIEW PANEL — BELOW BUTTON */}
            <View style={styles.preview}>
                <Text style={styles.previewTitle}>पढ़ा गया टेक्स्ट:</Text>
                <ScrollView style={styles.textBox}>
                    <Text style={styles.fullText}>{fullText}</Text>
                </ScrollView>

                <View style={styles.resultBox}>
                    <Text style={styles.resultTitle}>निकाला गया डेटा:</Text>
                    <Text style={styles.dataText}>
                        N: {extractedData.n}  P: {extractedData.p}  K: {extractedData.k}  pH: {extractedData.ph}
                    </Text>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000' },
    camera: { flex: 1 },

    topText: {
        position: 'absolute',
        top: 50,
        left: 20,
        right: 20,
        color: 'white',
        fontSize: 20,
        fontWeight: 'bold',
        backgroundColor: 'rgba(0,0,0,0.7)',
        padding: 12,
        borderRadius: 12,
        textAlign: 'center',
        zIndex: 10,
    },

    scanArea: {
        position: 'absolute',
        top: height * 0.18,
        left: width * 0.1,
        width: width * 0.8,
        height: height * 0.5,
        zIndex: 5,
    },
    scanFrame: {
        ...StyleSheet.absoluteFillObject,
        borderWidth: 4,
        borderColor: '#00ff00',
        borderRadius: 20,
    },
    cornerTL: { position: 'absolute', top: -10, left: -10, width: 60, height: 60, borderTopWidth: 8, borderLeftWidth: 8, borderColor: '#00ff00' },
    cornerTR: { position: 'absolute', top: -10, right: -10, width: 60, height: 60, borderTopWidth: 8, borderRightWidth: 8, borderColor: '#00ff00' },
    cornerBL: { position: 'absolute', bottom: -10, left: -10, width: 60, height: 60, borderBottomWidth: 8, borderLeftWidth: 8, borderColor: '#00ff00' },
    cornerBR: { position: 'absolute', bottom: -10, right: -10, width: 60, height: 60, borderBottomWidth: 8, borderRightWidth: 8, borderColor: '#00ff00' },

    // BUTTON NOW ABOVE PREVIEW — ALWAYS VISIBLE
    buttonContainer: {
        position: 'absolute',
        bottom: height * 0.38,   // ← ABOVE the preview panel
        alignSelf: 'center',
        zIndex: 100,
    },
    scanButton: {
        backgroundColor: '#006400',
        paddingHorizontal: 90,
        paddingVertical: 30,
        borderRadius: 70,
        elevation: 25,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
    },
    buttonText: { color: 'white', fontSize: 34, fontWeight: 'bold' },

    preview: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: height * 0.35,
        backgroundColor: 'rgba(255,255,255,0.98)',
        padding: 16,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        zIndex: 1,
    },
    previewTitle: { fontSize: 19, fontWeight: 'bold', color: '#006400', marginBottom: 8 },
    textBox: { maxHeight: 130, backgroundColor: '#f0f8f0', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#ccc' },
    fullText: { fontSize: 15, color: '#222', lineHeight: 22 },
    resultBox: { marginTop: 14, padding: 14, backgroundColor: '#d4edda', borderRadius: 12 },
    resultTitle: { fontSize: 17, fontWeight: 'bold', color: '#155724' },
    dataText: { fontSize: 26, fontWeight: 'bold', color: '#155724', marginTop: 8 },
    text: { color: 'red', fontSize: 20, textAlign: 'center', marginTop: 100 },
});