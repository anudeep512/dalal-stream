package com.scratch.typeextractor;

import java.lang.reflect.*;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

public class MyTypeExtractor {

    public String recursiveGetMapReturnType(Type tp){
        List<String> typeparams = new ArrayList<>();

        if(tp instanceof GenericArrayType){
            return "ARRAY<"+recursiveGetMapReturnType(((GenericArrayType) tp).getGenericComponentType())+">";
        }
        else if(tp instanceof ParameterizedType){
            for(var p : ((ParameterizedType) tp).getActualTypeArguments()){
                typeparams.add(recursiveGetMapReturnType(p));
            }
            return ((Class<?>) ((ParameterizedType) tp).getRawType()).getSimpleName()+ "<" + String.join(",",typeparams) + ">";
        }else if(tp instanceof Class<?>){
            if(Collection.class.isAssignableFrom((Class<?>)tp)){
                return "GENERIC<" + ((Class<?>) tp).getSimpleName() + ">";
            }
            else if(((Class<?>) tp).isEnum()){
                return "ENUM<"+ ((Class<?>) tp).getSimpleName() +">";
            }
            else if(((Class<?>) tp).isArray()) {
                return "ARRAY<" + ((Class<?>) tp).getComponentType().getSimpleName() + ">";
            }
            else if(((Class<?>) tp).isPrimitive() || ((Class<?>) tp).getName().startsWith("java.") || ((Class<?>) tp).getName().startsWith("javax.")){
                return ((Class<?>) tp).getSimpleName();
            }
            else {
                // if none of the above matches then we are looking are POJO that is how user-defined POJO are identified using elimination of cases
                List<String> lst = new ArrayList<>(List.of());
                for(Field field:((Class<?>) tp).getDeclaredFields()){
                    if(Modifier.isStatic(field.getModifiers()) || Modifier.isTransient(field.getModifiers())) continue;
                    lst.add(field.getName()+": "+recursiveGetMapReturnType(field.getGenericType()));
                }
                return "POJO<"+((Class<?>) tp).getSimpleName()+">{"+String.join(", ",lst)+"}";
            }
        }
        return "NOT A VALID TYPE";
    }

    public String getMapReturnType(MapFunction<?, ?> function){
        for(var tp: function.getClass().getGenericInterfaces()){
            if(tp instanceof ParameterizedType && ((ParameterizedType) tp).getRawType() == MapFunction.class){
                return recursiveGetMapReturnType(((ParameterizedType) tp).getActualTypeArguments()[1]);
            }
        }
        return "NOT EXTENDING MAP";
    }
}

//return ((Class<?>) ((ParameterizedType) tp).getActualTypeArguments()[1]).getSimpleName();