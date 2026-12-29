package com.scratch.typeextractor;

import com.scratch.typeextractor.cases.Stage1SimpleTypes;
import com.scratch.typeextractor.cases.Stage2ListsAndMaps;
import com.scratch.typeextractor.cases.Stage3ArraysEnumsGeneric;
import com.scratch.typeextractor.cases.Stage4Pojos;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.MalformedURLException;

import static org.junit.jupiter.api.Assertions.assertEquals;

class MyTypeExtractorTest{
    @Test
    void testStage1() throws MalformedURLException {
        MyTypeExtractor extractor = new MyTypeExtractor();
        for(var mp : Stage1SimpleTypes.EXPECTED.entrySet()){
            // here we are passing the reflection details by instantiating the class i.e., doing new Upper() so all the metadata will be loaded and that class has all the reflection details
            MapFunction<?,?> func = mp.getKey();
            assertEquals(mp.getValue(), extractor.getMapReturnType(func));
        }
    }

    @Test
    void testStage2() throws IOException {
        MyTypeExtractor extractor = new MyTypeExtractor();
        for(var mp : Stage2ListsAndMaps.EXPECTED.entrySet()){
            // here we are passing the reflection details by instantiating the class i.e., doing new Upper() so all the metadata will be loaded and that class has all the reflection details
            MapFunction<?,?> func = mp.getKey();
            assertEquals(mp.getValue(), extractor.getMapReturnType(func));
        }
    }

    @Test
    void testStage3() throws IOException {
        MyTypeExtractor extractor = new MyTypeExtractor();
        for(var mp : Stage3ArraysEnumsGeneric.EXPECTED.entrySet()){
            // here we are passing the reflection details by instantiating the class i.e., doing new Upper() so all the metadata will be loaded and that class has all the reflection details
            MapFunction<?,?> func = mp.getKey();
            assertEquals(mp.getValue(), extractor.getMapReturnType(func));
        }
    }

    @Test
    void testStage4() throws IOException {
        MyTypeExtractor extractor = new MyTypeExtractor();
        for(var mp : Stage4Pojos.EXPECTED.entrySet()){
            // here we are passing the reflection details by instantiating the class i.e., doing new Upper() so all the metadata will be loaded and that class has all the reflection details
            MapFunction<?,?> func = mp.getKey();
            assertEquals(mp.getValue(), extractor.getMapReturnType(func));
        }
    }
}