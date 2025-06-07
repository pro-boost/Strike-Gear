type JsonValue = string | number | boolean | null | JsonObject | JsonArray;
interface JsonObject { [key: string]: JsonValue }
type JsonArray = JsonValue[];

export const convertToCamelCase = <T extends JsonValue>(value: T): T => {
  if (Array.isArray(value)) {
    return value.map(convertToCamelCase) as T;
  }

  if (value !== null && typeof value === 'object') {
    const obj = value as JsonObject;
    const result: JsonObject = {};
    
    Object.keys(obj).forEach(key => {
      const camelKey = key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
      result[camelKey] = convertToCamelCase(obj[key]);
    });

    return result as T;
  }

  return value;
}; 